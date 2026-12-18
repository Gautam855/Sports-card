import 'server-only'
import { sql } from './db'

// Server-side SQL composition for the CMS. Values are always bind parameters;
// table names and relation definitions are application-owned, identifiers quoted.
const tables = new Set(['news', 'news_categories', 'category_players', 'custom_pages', 'profiles', 'comments', 'reactions', 'media', 'merchandise', 'site_scripts', 'api_key_config', 'analytics_events'])
export function identifier(name: string): string {
    if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new Error('Invalid SQL identifier')
    return `"${name}"`
}
type Row = Record<string, any>
type Result = { data: Row[] | null; count: number | null; error: (Error & { code?: string }) | null }
type Filter = { column: string; operator: string; value: unknown }
const relations: Record<string, Record<string, [string, string]>> = {
    news: { profiles: ['author_id', 'id'], news_categories: ['category_id', 'id'] },
    comments: { profiles: ['user_id', 'id'] },
    category_players: { news_categories: ['category_id', 'id'] },
}
function projection(table: string, fields: string): string {
    // Split top-level fields without splitting the columns inside a relation.
    const items = fields.match(/[^,()]+\([^()]*\)|[^,()]+/g) || []
    return items.map(raw => raw.trim()).filter(Boolean).map(item => {
        if (item === '*') return 't.*'
        const relation = /^(\w+):(\w+)\(([^()]*)\)$/.exec(item)
        if (!relation) return `t.${identifier(item)}`
        const [, alias, target, columns] = relation
        const keys = relations[table]?.[target]
        if (!keys) throw new Error('Unknown SQL relation')
        const pairs = columns.split(',').map(c => c.trim()).map(c => `${"'" + c + "'"}, r.${identifier(c)}`).join(', ')
        return `(SELECT jsonb_build_object(${pairs}) FROM ${identifier(target)} r WHERE r.${identifier(keys[1])} = t.${identifier(keys[0])}) AS ${identifier(alias)}`
    }).join(', ')
}
class TableQuery implements PromiseLike<Result> {
    private fields = '*'
    private filters: (Filter | Filter[])[] = []
    private orders: string[] = []
    private cap?: number
    private offset = 0
    private counted = false
    private head = false
    private action: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
    private rows: Row[] = []
    private conflict = 'id'
    constructor(private table: string) { if (!tables.has(table)) throw new Error('Unknown table') }
    select(fields = '*', options: { count?: string; head?: boolean } = {}) {
        this.fields = fields; this.counted = options.count === 'exact'; this.head = !!options.head; return this
    }
    eq(column: string, value: unknown) { return this.filter(column, '=', value) }
    neq(column: string, value: unknown) { return this.filter(column, '<>', value) }
    gte(column: string, value: unknown) { return this.filter(column, '>=', value) }
    ilike(column: string, value: unknown) { return this.filter(column, 'ILIKE', value) }
    in(column: string, value: unknown[]) { return this.filter(column, '= ANY', value) }
    is(column: string, value: null | boolean) { return this.filter(column, 'IS', value) }
    contains(column: string, value: unknown[]) { return this.filter(column, '@>', value) }
    whereAny(conditions: [string, '=' | 'ILIKE', unknown][]) {
        this.filters.push(conditions.map(([column, operator, value]) => ({ column, operator, value }))); return this
    }
    private filter(column: string, operator: string, value: unknown) { this.filters.push({ column, operator, value }); return this }
    order(column: string, options: { ascending?: boolean } = {}) {
        this.orders.push(`t.${identifier(column)} ${options.ascending === false ? 'DESC' : 'ASC'} NULLS LAST`); return this
    }
    limit(n: number) { if (!Number.isInteger(n) || n < 0) throw new Error('Invalid limit'); this.cap = n; return this }
    range(start: number, end: number) { this.limit(end - start + 1); if (!Number.isInteger(start) || start < 0) throw new Error('Invalid offset'); this.offset = start; return this }
    insert(rows: Row | Row[]) { this.action = 'insert'; this.rows = Array.isArray(rows) ? rows : [rows]; return this }
    update(row: Row) { this.action = 'update'; this.rows = [row]; return this }
    delete() { this.action = 'delete'; return this }
    upsert(rows: Row | Row[], options: { onConflict?: string } = {}) { this.insert(rows); this.action = 'upsert'; this.conflict = options.onConflict || 'id'; return this }
    async single(): Promise<{ data: Row | null; error: Result['error']; count: number | null }> {
        const result = await this.execute()
        if (!result.error && result.data?.length !== 1) return { ...result, data: null, error: new Error('Expected one row') }
        return { ...result, data: result.data?.[0] || null }
    }
    async maybeSingle(): Promise<{ data: Row | null; error: Result['error']; count: number | null }> {
        const result = await this.execute()
        if (!result.error && (result.data?.length || 0) > 1) return { ...result, data: null, error: new Error('Expected at most one row') }
        return { ...result, data: result.data?.[0] || null }
    }
    then<T = Result, U = never>(resolve?: ((value: Result) => T | PromiseLike<T>) | null, reject?: ((reason: any) => U | PromiseLike<U>) | null): PromiseLike<T | U> { return this.execute().then(resolve, reject) }
    private async execute(): Promise<Result> {
        try {
            const values: unknown[] = []
            const bind = (value: unknown) => { values.push(value); return `$${values.length}` }
            const expression = (f: Filter) => {
                const col = `t.${identifier(f.column)}`
                if (f.operator === 'IS') {
                    if (f.value !== null && typeof f.value !== 'boolean') throw new Error('Invalid IS value')
                    return `${col} IS ${f.value === null ? 'NULL' : f.value ? 'TRUE' : 'FALSE'}`
                }
                const p = bind(f.value)
                return `${col} ${f.operator} ${f.operator === '= ANY' ? `(${p})` : p}`
            }
            const where = this.filters.length ? ' WHERE ' + this.filters.map(f => Array.isArray(f) ? `(${f.map(expression).join(' OR ')})` : expression(f)).join(' AND ') : ''
            const table = identifier(this.table)
            let count: number | null = null
            if (this.counted) {
                const result = await sql(`SELECT count(*)::integer AS count FROM ${table} t${where}`, [...values])
                count = result.rows[0].count
                if (this.head) return { data: null, count, error: null }
            }
            let source = `${table} t`
            if (this.action !== 'select') {
                if ((this.action === 'update' || this.action === 'delete') && !this.filters.length) throw new Error('Mutation requires a filter')
                let mutation: string
                if (this.action === 'delete') mutation = `DELETE FROM ${table} t${where}`
                else {
                    const columns = Object.keys(this.rows[0] || {}).filter(c => this.rows[0][c] !== undefined)
                    if (!columns.length) throw new Error('Empty mutation')
                    const valueFor = (row: Row, c: string) => ['faqs', 'attributes', 'metadata'].includes(c) && row[c] !== null ? JSON.stringify(row[c]) : row[c]
                    if (this.action === 'update') mutation = `UPDATE ${table} t SET ${columns.map(c => `${identifier(c)} = ${bind(valueFor(this.rows[0], c))}`).join(', ')}${where}`
                    else {
                        mutation = `INSERT INTO ${table} (${columns.map(identifier).join(', ')}) VALUES ${this.rows.map(row => `(${columns.map(c => bind(valueFor(row, c))).join(', ')})`).join(', ')}`
                        if (this.action === 'upsert') mutation += ` ON CONFLICT (${this.conflict.split(',').map(c => identifier(c.trim())).join(', ')}) DO UPDATE SET ${columns.map(c => `${identifier(c)} = EXCLUDED.${identifier(c)}`).join(', ')}`
                    }
                }
                source = `changed t`
                const result = await sql(`WITH changed AS (${mutation} RETURNING *) SELECT ${projection(this.table, this.fields)} FROM ${source}`, values)
                return { data: result.rows, count, error: null }
            }
            let query = `SELECT ${projection(this.table, this.fields)} FROM ${source}${where}`
            if (this.orders.length) query += ' ORDER BY ' + this.orders.join(', ')
            if (this.cap !== undefined) query += ` LIMIT ${bind(this.cap)}`
            if (this.offset) query += ` OFFSET ${bind(this.offset)}`
            return { data: (await sql(query, values)).rows, count, error: null }
        } catch (error) { return { data: null, count: null, error: error as Result['error'] } }
    }
}
export const database = { table: (name: string) => new TableQuery(name) }
