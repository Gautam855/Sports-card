import 'server-only'
import { Pool, types, type PoolClient, type QueryResultRow } from 'pg'

// Keep API timestamps as ISO strings, including JSON aggregates and cached reads.
types.setTypeParser(1184, value => new Date(value).toISOString())
types.setTypeParser(1114, value => new Date(value + 'Z').toISOString())
const globalDB = globalThis as typeof globalThis & { postgresPool?: Pool }
export function getPool(): Pool {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
    return globalDB.postgresPool ??= new Pool({
        connectionString: process.env.DATABASE_URL,
        max: Number(process.env.PG_POOL_MAX || 10),
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
        statement_timeout: 15_000,
        application_name: 'sports-media-platform',
    }).on('error', error => console.error('[Database] Idle connection error:', error.message))
}
export async function sql<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []) {
    return getPool().query<T>(text, values)
}
export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await getPool().connect()
    try {
        await client.query('BEGIN')
        const result = await work(client)
        await client.query('COMMIT')
        return result
    } catch (error) {
        await client.query('ROLLBACK')
        throw error
    } finally { client.release() }
}
