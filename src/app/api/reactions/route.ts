import { NextResponse } from 'next/server'
import { requestUser } from '@/lib/auth'
import { sql } from '@/lib/db'
import { toggleLike } from '@/lib/api/comments'
import { revalidateTag } from 'next/cache'
import { z } from 'zod'
const input = z.object({ contentId: z.string().uuid(), contentType: z.enum(['news', 'comment']).default('news') })
export async function GET(req: Request) {
    const user = await requestUser(req)
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const parsed = input.safeParse(Object.fromEntries(new URL(req.url).searchParams))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid content' }, { status: 400 })
    const { contentId, contentType } = parsed.data
    const { rowCount } = await sql('SELECT id FROM reactions WHERE content_id = $1 AND user_id = $2 AND content_type = $3', [contentId, user.userId, contentType])
    return NextResponse.json({ liked: !!rowCount })
}
export async function POST(req: Request) {
    try {
        const user = await requestUser(req)
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        const parsed = input.safeParse(await req.json())
        if (!parsed.success) return NextResponse.json({ error: 'Invalid content' }, { status: 400 })
        const result = await toggleLike(parsed.data.contentId, user.userId, parsed.data.contentType)
        revalidateTag('news', { expire: 0 }); revalidateTag('comments', { expire: 0 })
        return NextResponse.json({ success: true, ...result })
    } catch { return NextResponse.json({ error: 'Unable to update reaction' }, { status: 500 }) }
}
