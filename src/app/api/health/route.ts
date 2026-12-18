import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { mkdir, access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { storageRoot } from '@/lib/storage'
export const dynamic = 'force-dynamic'
export async function GET() {
    try {
        await sql('SELECT 1')
        await mkdir(storageRoot, { recursive: true })
        await access(storageRoot, constants.W_OK)
        return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
    } catch { return NextResponse.json({ ok: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } }) }
}
