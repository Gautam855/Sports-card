import { NextResponse } from 'next/server'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { storagePath, contentTypes } from '@/lib/storage'
export async function GET(_req: Request, { params }: { params: Promise<{ filename: string }> }) {
    try {
        const { filename } = await params
        if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(html|txt|xml|json)$/.test(filename)) return new NextResponse(null, { status: 404 })
        const body = await readFile(await storagePath('site-files', [filename]))
        return new NextResponse(new Uint8Array(body), { headers: { 'Content-Type': contentTypes[extname(filename)], 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } })
    } catch { return NextResponse.json({ error: 'Not found' }, { status: 404 }) }
}
