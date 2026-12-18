import os from 'node:os'
import path from 'node:path'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { readFile, rm, mkdtemp } from 'node:fs/promises'
import assert from 'node:assert/strict'
let downloads = 0, blocked = false
const directory = await mkdtemp(path.join(os.tmpdir(), 'sports-storage-migration-'))
const server = createServer(async (req, res) => {
    if (blocked) { res.writeHead(402); res.end(); return }
    if (req.method === 'POST') {
        let text = ''; for await (const chunk of req) text += chunk
        const { prefix } = JSON.parse(text)
        const objects = prefix === '' ? [{ name: 'nested', id: null, metadata: null }] : [{ name: 'test.webp', id: 'object-id', metadata: { size: 4 } }]
        res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(objects))
    } else { downloads++; res.end('data') }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
async function run() {
    return new Promise(done => {
        const child = spawn(process.execPath, ['scripts/migrate-from-supabase/storage.mjs'], { env: { ...process.env, SOURCE_STORAGE_URL: `http://127.0.0.1:${server.address().port}`, SOURCE_STORAGE_KEY: 'fixture', STORAGE_ROOT: directory }, stdio: ['ignore','pipe','pipe'] })
        let output = ''; child.stdout.on('data', data => output += data); child.stderr.on('data', data => output += data)
        child.on('exit', code => done({ code, output }))
    })
}
try {
    await rm(directory, { recursive: true, force: true })
    const first = await run(); assert.equal(first.code, 0, first.output)
    assert.equal(downloads, 2)
    assert.equal(await readFile(directory + '/media/nested/test.webp', 'utf8'), 'data')
    assert.equal(await readFile(directory + '/site-files/nested/test.webp', 'utf8'), 'data')
    const second = await run(); assert.equal(second.code, 0, second.output); assert.equal(downloads, 2)
    blocked = true
    const third = await run(); assert.equal(third.code, 1); assert.match(third.output, /402/)
    console.log('Storage migration passed: nested buckets, file contents, resume, 402 support.')
} finally { server.closeAllConnections(); await new Promise(done => server.close(done)); await rm(directory, { recursive: true, force: true }) }
