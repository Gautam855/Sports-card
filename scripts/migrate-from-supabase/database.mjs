#!/usr/bin/env node
// Direct PostgreSQL migration: no REST gateway, cloud SDK or quota-limited API.
import pg from 'pg'
import { mkdir, readFile, writeFile, open } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { spawn } from 'node:child_process'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const [command, directory = 'migration-export'] = process.argv.slice(2)
const root = resolve(directory)
const quote = name => '"' + name.replaceAll('"', '""') + '"'
const tableName = name => 'public.' + quote(name)
const db = new pg.Client({ connectionString: command === 'export' ? process.env.SOURCE_DATABASE_URL : process.env.DATABASE_URL, connectionTimeoutMillis: 15000 })
if (!['export', 'import'].includes(command) || !(command === 'export' ? process.env.SOURCE_DATABASE_URL : process.env.DATABASE_URL)) throw new Error('Usage: SOURCE_DATABASE_URL=... node database.mjs export [directory] or DATABASE_URL=... node database.mjs import [directory]')
async function dump(snapshot, format, filename) {
    const uri = new URL(process.env.SOURCE_DATABASE_URL)
    const environment = { ...process.env, PGHOST: uri.hostname, PGPORT: uri.port || '5432', PGUSER: decodeURIComponent(uri.username), PGPASSWORD: decodeURIComponent(uri.password), PGDATABASE: uri.pathname.slice(1), PGSSLMODE: uri.searchParams.get('sslmode') || 'require', ...(uri.searchParams.get('sslrootcert') ? { PGSSLROOTCERT: uri.searchParams.get('sslrootcert') } : {}) }
    const args = ['--schema=public', '--no-owner', '--no-acl', `--snapshot=${snapshot}`, `--format=${format}`, `--file=${filename}`]
    if (format === 'plain') args.push('--schema-only')
    await new Promise((done, fail) => {
        const child = spawn(process.env.PG_DUMP || 'pg_dump', args, { env: environment, stdio: ['ignore', 'ignore', 'pipe'] })
        let stderr = ''
        child.stderr.on('data', data => { stderr += data })
        child.on('error', fail)
        child.on('exit', code => code === 0 ? done() : fail(new Error(`pg_dump failed (${code}). Check client/server versions and direct connection access. ${stderr.replaceAll(process.env.SOURCE_DATABASE_URL, '[redacted]')}`)))
    })
}
try {
    await db.connect()
    if (command === 'export') {
        await mkdir(root, { recursive: true, mode: 0o700 })
        // An incomplete export never has a manifest. Never overwrite a completed export.
        try { await readFile(join(root, 'manifest.json')); throw new Error('Use a new export directory') }
        catch (error) { if (error.code !== 'ENOENT') throw error }
        await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
        const snapshot = (await db.query('SELECT pg_export_snapshot() AS snapshot')).rows[0].snapshot
        const tables = (await db.query("SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename")).rows
        const enums = (await db.query("SELECT t.typname AS name, array_agg(e.enumlabel::text ORDER BY e.enumsortorder) AS labels FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' GROUP BY t.typname")).rows
        const sequences = (await db.query("SELECT sequencename AS name, start_value::text, min_value::text, max_value::text, increment_by::text, cycle FROM pg_sequences WHERE schemaname='public'")).rows
        const manifest = { version: 1, exportedAt: new Date().toISOString(), enums, sequences, tables: [], omittedDependencies: [] }
        await dump(snapshot, 'custom', join(root, 'public.dump'))
        await dump(snapshot, 'plain', join(root, 'schema.sql'))
        for (const { name } of tables) {
            const columns = (await db.query(`SELECT a.attname AS name, format_type(a.atttypid,a.atttypmod) AS type,
                pg_get_expr(d.adbin,d.adrelid) AS default, a.attnotnull AS not_null, a.attidentity AS identity, a.attgenerated AS generated
                FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
                LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
                WHERE n.nspname='public' AND c.relname=$1 AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`, [name])).rows
            const indexes = (await db.query("SELECT indexname AS name, indexdef AS definition FROM pg_indexes WHERE schemaname='public' AND tablename=$1", [name])).rows
            const constraints = (await db.query(`SELECT con.conname AS name, con.contype AS type, pg_get_constraintdef(con.oid) AS definition,
                rn.nspname AS referenced_schema FROM pg_constraint con JOIN pg_class t ON t.oid=con.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
                LEFT JOIN pg_class r ON r.oid=con.confrelid LEFT JOIN pg_namespace rn ON rn.oid=r.relnamespace
                WHERE n.nspname='public' AND t.relname=$1 AND con.contype IN ('p','u','f','c')`, [name])).rows
            const filename = `${manifest.tables.length}.ndjson`
            const file = await open(join(root, filename), 'w', 0o600)
            let count = 0
            await db.query(`DECLARE migration_rows NO SCROLL CURSOR FOR SELECT to_jsonb(t)::text AS row FROM ${tableName(name)} t`)
            try {
                while (true) {
                    const { rows } = await db.query('FETCH 500 FROM migration_rows')
                    if (!rows.length) break
                    await file.write(rows.map(r => r.row).join('\n') + '\n')
                    count += rows.length
                }
            } finally { await file.close(); await db.query('CLOSE migration_rows') }
            manifest.tables.push({ name, filename, count, columns, indexes, constraints })
            for (const c of constraints) if (c.referenced_schema && c.referenced_schema !== 'public') manifest.omittedDependencies.push(`${name}.${c.name}: ${c.definition}`)
            console.log(`Exported ${name}: ${count} rows`)
        }
        await db.query('COMMIT')
        await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 })
        console.log('Consistent archive, complete public schema and portable row export created.')
    } else {
        const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'))
        if (manifest.version !== 1) throw new Error('Unsupported export format')
        await db.query('BEGIN')
        await db.query("SET LOCAL statement_timeout = '0'")
        // Canonical schema is additive and contains no sample data.
        const baseline = await readFile(fileURLToPath(new URL('../../db/init.sql', import.meta.url)), 'utf8')
        await db.query(baseline.replace(/^BEGIN;$/m, '').replace(/^COMMIT;$/m, ''))
        const targetTables = (await db.query("SELECT tablename AS name FROM pg_tables WHERE schemaname='public'")).rows
        for (const { name } of targetTables) {
            if ((await db.query(`SELECT 1 FROM ${tableName(name)} LIMIT 1`)).rowCount) throw new Error(`Target ${name} is not empty. Use a fresh database; imports never overwrite live rows.`)
        }
        for (const item of manifest.enums) {
            const exists = await db.query("SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typname=$1", [item.name])
            if (!exists.rowCount) await db.query(`CREATE TYPE ${tableName(item.name)} AS ENUM (${item.labels.map(v => "'" + v.replaceAll("'", "''") + "'").join(',')})`)
        }
        for (const sequence of manifest.sequences) {
            await db.query(`CREATE SEQUENCE IF NOT EXISTS ${tableName(sequence.name)} INCREMENT BY ${sequence.increment_by} MINVALUE ${sequence.min_value} MAXVALUE ${sequence.max_value} START WITH ${sequence.start_value} ${sequence.cycle ? 'CYCLE' : 'NO CYCLE'}`)
        }
        const baselineIndexes = new Map()
        const sourceEnums = new Set(manifest.enums.map(item => item.name))
        for (const table of manifest.tables) {
            await db.query(`CREATE TABLE IF NOT EXISTS ${tableName(table.name)} ()`)
            const known = new Map((await db.query(`SELECT a.attname AS name, format_type(a.atttypid,a.atttypmod) AS type, a.attnum
                FROM pg_attribute a WHERE a.attrelid=$1::regclass AND a.attnum>0 AND NOT a.attisdropped`, [`public.${quote(table.name)}`])).rows.map(c => [c.name, c]))
            for (const column of table.columns) {
                const current = known.get(column.name)
                if (current) {
                    // Preserve nullable legacy values rather than inventing owners or dropping rows.
                    if (!column.not_null) await db.query(`ALTER TABLE ${tableName(table.name)} ALTER COLUMN ${quote(column.name)} DROP NOT NULL`)
                    if (current.type !== column.type && sourceEnums.has(column.type.replace(/^public\./, ''))) {
                        // Baseline text checks/defaults and partial indexes need rebinding to the source enum.
                        const checks = (await db.query("SELECT conname FROM pg_constraint WHERE conrelid=$1::regclass AND contype='c' AND $2::smallint=ANY(conkey)", [`public.${quote(table.name)}`, current.attnum])).rows
                        for (const check of checks) await db.query(`ALTER TABLE ${tableName(table.name)} DROP CONSTRAINT ${quote(check.conname)}`)
                        const indexes = (await db.query(`SELECT i.relname AS name, pg_get_indexdef(i.oid) AS definition
                            FROM pg_index x JOIN pg_class i ON i.oid=x.indexrelid WHERE x.indrelid=$1::regclass
                            AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid=x.indexrelid)`, [`public.${quote(table.name)}`])).rows
                        for (const index of indexes) {
                            baselineIndexes.set(index.name, index.definition.replace(/('(?:[^']|'')*')::text/g, '$1'))
                            await db.query(`DROP INDEX public.${quote(index.name)}`)
                        }
                        await db.query(`ALTER TABLE ${tableName(table.name)} ALTER COLUMN ${quote(column.name)} DROP DEFAULT`)
                        await db.query(`ALTER TABLE ${tableName(table.name)} ALTER COLUMN ${quote(column.name)} TYPE ${column.type} USING ${quote(column.name)}::text::${column.type}`)
                        if (column.default) await db.query(`ALTER TABLE ${tableName(table.name)} ALTER COLUMN ${quote(column.name)} SET DEFAULT ${column.default}`)
                    } else if (current.type !== column.type) {
                        throw new Error(`Review incompatible column type ${table.name}.${column.name}: target ${current.type}, source ${column.type}`)
                    }
                    continue
                }
                if (column.generated) throw new Error(`Review generated column ${table.name}.${column.name} in schema.sql before import`)
                const value = column.default && !/\bauth\.|\bstorage\./i.test(column.default) ? ` DEFAULT ${column.default}` : ''
                await db.query(`ALTER TABLE ${tableName(table.name)} ADD COLUMN ${quote(column.name)} ${column.type}${value}${column.not_null ? ' NOT NULL' : ''}`)
            }
        }
        // Defer FK creation until all data is loaded (including self-referencing comments).
        // Existing baseline FKs are dropped and recreated in this same transaction.
        const foreignKeys = (await db.query("SELECT con.conname AS name, t.relname AS table, pg_get_constraintdef(con.oid) AS definition FROM pg_constraint con JOIN pg_class t ON t.oid=con.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND con.contype='f'")).rows
        for (const fk of foreignKeys) await db.query(`ALTER TABLE ${tableName(fk.table)} DROP CONSTRAINT ${quote(fk.name)}`)
        for (const table of manifest.tables) {
            const columns = table.columns.filter(c => !c.generated).map(c => c.name)
            let batch = [], imported = 0
            const flush = async () => {
                if (!batch.length) return
                await db.query(`INSERT INTO ${tableName(table.name)} (${columns.map(quote).join(',')}) OVERRIDING SYSTEM VALUE SELECT ${columns.map(quote).join(',')} FROM jsonb_populate_recordset(NULL::${tableName(table.name)}, $1::jsonb)`, [JSON.stringify(batch)])
                imported += batch.length; batch = []
            }
            const rows = createInterface({ input: createReadStream(join(root, table.filename)), crlfDelay: Infinity })
            for await (const line of rows) { if (line.trim()) batch.push(JSON.parse(line)); if (batch.length === 500) await flush() }
            await flush()
            if (imported !== table.count) throw new Error(`Row count mismatch: ${table.name}`)
            for (const c of table.columns) if (c.default?.startsWith('nextval(')) {
                await db.query(`ALTER TABLE ${tableName(table.name)} ALTER COLUMN ${quote(c.name)} SET DEFAULT ${c.default}`)
                await db.query(`SELECT setval(pg_get_serial_sequence($1,$2), COALESCE((SELECT max(${quote(c.name)}) FROM ${tableName(table.name)}), 1), EXISTS(SELECT 1 FROM ${tableName(table.name)}))`, [`public.${table.name}`, c.name])
                // Source sequence may not yet be OWNED BY on a newly added column.
                const sourceSeq = /nextval\('([^']+)'::regclass\)/.exec(c.default)
                if (sourceSeq) await db.query(`SELECT setval($1::regclass, COALESCE((SELECT max(${quote(c.name)}) FROM ${tableName(table.name)}), 1), EXISTS(SELECT 1 FROM ${tableName(table.name)}))`, [sourceSeq[1]])
            }
            console.log(`Imported ${table.name}: ${imported} rows`)
        }
        for (const table of manifest.tables) {
            const existing = new Set((await db.query("SELECT conname FROM pg_constraint WHERE conrelid=$1::regclass", [`public.${quote(table.name)}`])).rows.map(c => c.conname))
            for (const c of table.constraints) {
                if (existing.has(c.name) || (c.referenced_schema && c.referenced_schema !== 'public')) continue
                if (c.type === 'p' && (await db.query("SELECT 1 FROM pg_constraint WHERE conrelid=$1::regclass AND contype='p'", [`public.${quote(table.name)}`])).rowCount) continue
                await db.query(`ALTER TABLE ${tableName(table.name)} ADD CONSTRAINT ${quote(c.name)} ${c.definition}`)
            }
            for (const index of table.indexes) {
                if (!(await db.query('SELECT to_regclass($1) AS name', [`public.${quote(index.name)}`])).rows[0].name) await db.query(index.definition)
            }
        }
        for (const [name, definition] of baselineIndexes) {
            if (!(await db.query('SELECT to_regclass($1) AS name', [`public.${quote(name)}`])).rows[0].name) await db.query(definition)
        }
        for (const fk of foreignKeys) {
            const exists = await db.query('SELECT 1 FROM pg_constraint WHERE conrelid=$1::regclass AND conname=$2', [`public.${quote(fk.table)}`, fk.name])
            if (!exists.rowCount) await db.query(`ALTER TABLE ${tableName(fk.table)} ADD CONSTRAINT ${quote(fk.name)} ${fk.definition}`)
        }
        await db.query('COMMIT')
        await db.query('ANALYZE')
        console.log('Import committed. Review omitted managed-schema dependencies in manifest.json; original functions/policies/triggers remain in public.dump for inspection.')
    }
} catch (error) {
    await db.query('ROLLBACK').catch(() => {})
    console.error(error instanceof Error ? error.message : 'Migration failed')
    process.exitCode = 1
} finally { await db.end() }
