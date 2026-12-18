import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/api/admin-auth'
import { storagePath, storageRoot } from '@/lib/storage'
import { mkdir, readdir, writeFile, rename, unlink } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
const validName = (name: string) => /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(html|txt|xml|json)$/.test(name)
export async function GET(req: Request) {
    const auth = await verifyAdmin(req)
    if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })
    await mkdir(path.join(storageRoot, 'site-files'), { recursive: true })
    const entries = await readdir(path.join(storageRoot, 'site-files'), { withFileTypes: true })
    return NextResponse.json({ files: entries.filter(f => f.isFile() && validName(f.name)).map(f => f.name).sort() })
}
export async function POST(req: Request) {
    try {
        const auth = await verifyAdmin(req)
        if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })
        const file = (await req.formData()).get('file')
        if (!(file instanceof File)) return NextResponse.json({ error: 'No file provided' }, { status: 400 })
        if (!validName(file.name)) return NextResponse.json({ error: 'Invalid filename or file type. Allowed: .html, .txt, .xml, .json' }, { status: 400 })
        if (file.size > 100 * 1024) return NextResponse.json({ error: 'File too large. Max 100KB.' }, { status: 400 })
        const destination = await storagePath('site-files', [file.name], true)
        const temporary = destination + '.' + randomUUID() + '.tmp'
        await writeFile(temporary, new Uint8Array(await file.arrayBuffer()), { flag: 'wx', mode: 0o644 })
        await rename(temporary, destination)
        return NextResponse.json({ filename: file.name, size: file.size }, { status: 201 })
    } catch { return NextResponse.json({ error: 'Upload failed' }, { status: 500 }) }
}
export async function DELETE(req: Request) {
    try {
        const auth = await verifyAdmin(req)
        if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })
        const filename = new URL(req.url).searchParams.get('filename')
        if (!filename || !validName(filename)) return NextResponse.json({ error: 'Invalid filename' }, { status: 400 })
        await unlink(await storagePath('site-files', [filename]))
        return NextResponse.json({ success: true })
    } catch { return NextResponse.json({ error: 'Delete failed' }, { status: 500 }) }
}
