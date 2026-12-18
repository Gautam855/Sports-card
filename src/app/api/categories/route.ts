import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
export async function GET() {
    const { rows } = await sql('SELECT id, name, slug, color FROM news_categories ORDER BY name')
    return NextResponse.json({ categories: rows })
}

export const dynamic = 'force-dynamic'
