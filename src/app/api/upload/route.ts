import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/api/admin-auth'
import { storagePath } from '@/lib/storage'
import { writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
sharp.concurrency(1)
export async function POST(req: Request) {
    try {
        const auth = await verifyAdmin(req)
        if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })
        if (Number(req.headers.get('content-length') || 0) > 51 * 1024 * 1024) return NextResponse.json({ error: 'File too large. Max 50MB.' }, { status: 400 })
        const data = await req.formData()
        const file = data.get('file')
        const folder = String(data.get('folder') || 'blog-images')
        if (!(file instanceof File)) return NextResponse.json({ error: 'No file provided' }, { status: 400 })
        if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(folder)) return NextResponse.json({ error: 'Invalid folder' }, { status: 400 })
        if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(file.type)) return NextResponse.json({ error: 'Invalid file type. Allowed: JPG, PNG, WebP, GIF, AVIF' }, { status: 400 })
        if (file.size > 50 * 1024 * 1024) return NextResponse.json({ error: 'File too large. Max 50MB.' }, { status: 400 })
        const buffer = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 }).rotate().resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 80, effort: 4 }).toBuffer()
        const filename = `${randomUUID()}.webp`
        await writeFile(await storagePath('media', [...folder.split('/'), filename], true), buffer, { flag: 'wx', mode: 0o644 })
        const storedPath = `${folder}/${filename}`
        return NextResponse.json({ url: `/uploads/${storedPath}`, path: storedPath, size: buffer.length, originalSize: file.size, type: 'image/webp' })
    } catch (error) {
        console.error('[Upload]', error instanceof Error ? error.message : 'Upload failed')
        return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
    }
}
