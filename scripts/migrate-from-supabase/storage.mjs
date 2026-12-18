#!/usr/bin/env node
import { mkdir, stat, rename, open, realpath } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
const origin = process.env.SOURCE_STORAGE_URL?.replace(/\/$/, '')
const key = process.env.SOURCE_STORAGE_KEY
const destination = path.resolve(process.env.STORAGE_ROOT || 'storage')
if (!origin || !key) throw new Error('Set SOURCE_STORAGE_URL to the old project origin and SOURCE_STORAGE_KEY to its service-role key')
async function request(url, options = {}) {
    for (let attempt = 0; attempt < 5; attempt++) {
        let response
        try { response = await fetch(url, { ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, ...options.headers }, signal: AbortSignal.timeout(120000) }) }
        catch (error) {
            if (attempt === 4) throw error
            await new Promise(done => setTimeout(done, 1000 * 2 ** attempt))
            continue
        }
        if (response.status === 402) throw new Error('Storage gateway is quota blocked (402). Unblock the project, export through the dashboard, or use the S3 procedure in README.md. Completed files remain safe to resume.')
        if (response.ok) return response
        if (![429, 500, 502, 503, 504].includes(response.status)) throw new Error(`Storage HTTP ${response.status}`)
        await response.body?.cancel()
        await new Promise(done => setTimeout(done, 1000 * 2 ** attempt))
    }
    throw new Error('Storage failed after 5 attempts')
}
async function walk(bucket, prefix = '') {
    let offset = 0
    while (true) {
        const rows = await (await request(`${origin}/storage/v1/object/list/${bucket}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }) })).json()
        if (!Array.isArray(rows)) throw new Error('Invalid storage listing')
        for (const row of rows) {
            if (!row.name || row.name === '.' || row.name === '..' || /[\/\\\x00-\x1f]/.test(row.name)) throw new Error('Unsafe object name')
            const object = prefix ? `${prefix}/${row.name}` : row.name
            if (!row.id && !row.metadata) { await walk(bucket, object); continue }
            const folder = path.resolve(destination, bucket)
            const filename = path.resolve(folder, object)
            if (!filename.startsWith(folder + path.sep)) throw new Error('Unsafe object path')
            await mkdir(path.dirname(filename), { recursive: true })
            const resolvedFolder = await realpath(folder)
            const resolvedDestination = await realpath(destination)
            if (resolvedFolder !== path.join(resolvedDestination, bucket)) throw new Error('Symlink outside storage folder')
            const parent = await realpath(path.dirname(filename))
            if (parent !== resolvedFolder && !parent.startsWith(resolvedFolder + path.sep)) throw new Error('Symlink outside storage folder')
            const expectedSize = row.metadata?.size ?? row.metadata?.contentLength
            try { if (expectedSize !== undefined && (await stat(filename)).size === Number(expectedSize)) { console.log(`Already downloaded ${bucket}/${object}`); continue } } catch (error) { if (error.code !== 'ENOENT') throw error }
            const response = await request(`${origin}/storage/v1/object/authenticated/${bucket}/${object.split('/').map(encodeURIComponent).join('/')}`)
            const temporary = filename + '.part'
            const file = await open(temporary, 'w', 0o644)
            try { await pipeline(Readable.fromWeb(response.body), file.createWriteStream()) } finally { await file.close() }
            const downloaded = (await stat(temporary)).size
            if (expectedSize !== undefined && downloaded !== Number(expectedSize)) throw new Error(`Size mismatch for ${object}`)
            await rename(temporary, filename)
            console.log(`Downloaded ${bucket}/${object}: ${downloaded} bytes`)
        }
        if (rows.length < 1000) break
        offset += rows.length
    }
}
for (const bucket of ['media', 'site-files']) {
    await mkdir(path.join(destination, bucket), { recursive: true })
    await walk(bucket)
}
