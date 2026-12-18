#!/usr/bin/env node
import pg from 'pg'
const origin = process.env.SOURCE_STORAGE_URL?.replace(/\/$/, '')
const target = (process.env.TARGET_MEDIA_BASE || '/uploads').replace(/\/$/, '')
if (!origin || !process.env.DATABASE_URL) throw new Error('Set SOURCE_STORAGE_URL (old project origin) and DATABASE_URL (target)')
const url = new URL(origin)
if (!['https:', 'http:'].includes(url.protocol) || url.pathname !== '/') throw new Error('SOURCE_STORAGE_URL must be an origin without a path')
const quote = name => '"' + name.replaceAll('"', '""') + '"'
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
try {
    await client.connect(); await client.query('BEGIN')
    const columns = (await client.query(`SELECT table_name, column_name, data_type, udt_name FROM information_schema.columns
        WHERE table_schema='public' AND is_generated='NEVER' AND (data_type IN ('text','character varying','json','jsonb') OR udt_name='_text')`)).rows
    for (const { table_name: table, column_name: column, data_type: type, udt_name: udt } of columns) {
        // JSON and text arrays are rewritten as serialized values and cast back atomically.
        const cast = udt === '_text' ? 'text[]' : type === 'character varying' ? 'varchar' : type
        const field = quote(column)
        let expression = `${field}::text`
        const params = []
        for (const [bucket, base] of [['media', target], ['site-files', '/api/site-files']]) {
            for (const access of ['public', 'authenticated']) {
                params.push(`${origin}/storage/v1/object/${access}/${bucket}/`, `${base}/`)
                expression = `replace(${expression}, $${params.length - 1}, $${params.length})`
            }
        }
        // strpos makes the old origin a literal, including projects with custom domains.
        params.push(origin + '/storage/v1/object/')
        const result = await client.query(`UPDATE public.${quote(table)} SET ${field} = (${expression})::${cast}
            WHERE strpos(${field}::text, $${params.length}) > 0 AND ${field}::text IS DISTINCT FROM ${expression}`, params)
        if (result.rowCount) console.log(`${table}.${column}: ${result.rowCount} rows rewritten`)
    }
    await client.query('COMMIT')
    console.log('URL rewrite complete. Re-running changes no already-migrated URLs.')
} catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error }
finally { await client.end() }
