import { NextResponse } from 'next/server'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { storagePath, contentTypes } from '@/lib/storage'
export const runtime = 'nodejs'
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
    try {
        const { path } = await params
        const filename = await storagePath('media', path)
        const type = contentTypes[extname(filename).toLowerCase()]
        if (!type?.startsWith('image/')) return new NextResponse(null, { status: 404 })
        return new NextResponse(new Uint8Array(await readFile(filename)), { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } })
    } catch { return new NextResponse(null, { status: 404 }) }
}
