import { NextResponse } from 'next/server'
import { requestUser } from '@/lib/auth'
import { toggleLike } from '@/lib/api/comments'
import { revalidateTag } from 'next/cache'
import { z } from 'zod'
export async function POST(req: Request) {
    try {
        const user = await requestUser(req)
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        const { articleId } = await req.json()
        if (!z.string().uuid().safeParse(articleId).success) return NextResponse.json({ error: 'Invalid article' }, { status: 400 })
        const result = await toggleLike(articleId, user.userId)
        revalidateTag('news', { expire: 0 })
        return NextResponse.json({ success: true, ...result })
    } catch { return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 }) }
}
