import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/api/admin-auth'
import { saveArticle } from '@/lib/api/blog-admin'
import { sql } from '@/lib/db'
import { revalidateTag } from 'next/cache'
import { z } from 'zod'
type Context = { params: Promise<{ id: string }> }
export async function GET(req: Request, { params }: Context) {
    const auth = await verifyAdmin(req)
    if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })
    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    const { rows } = await sql('SELECT * FROM news WHERE id = $1', [id])
    return rows[0] ? NextResponse.json({ article: rows[0] }) : NextResponse.json({ error: 'Not found' }, { status: 404 })
}
export async function PUT(req: Request, { params }: Context) {
    const auth = await verifyAdmin(req)
    if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })
    try {
        const { id } = await params
        if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
        return NextResponse.json({ article: await saveArticle(await req.json(), auth.userId, id) })
    } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Save failed' }, { status: 400 }) }
}
export async function DELETE(req: Request, { params }: Context) {
    const auth = await verifyAdmin(req)
    if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })
    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    const result = await sql('DELETE FROM news WHERE id = $1 RETURNING id', [id])
    if (!result.rowCount) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    revalidateTag('news', { expire: 0 })
    return NextResponse.json({ success: true })
}
