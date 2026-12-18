import { NextResponse } from 'next/server'
import { requestUser } from '@/lib/auth'
import { getComments, addComment } from '@/lib/api/comments'
import { revalidateTag } from 'next/cache'
import { z } from 'zod'
const input = z.object({ articleId: z.string().uuid(), body: z.string().trim().min(1).max(5000), parentId: z.string().uuid().nullable().optional() })
export async function GET(req: Request) {
    const articleId = new URL(req.url).searchParams.get('articleId')
    if (!z.string().uuid().safeParse(articleId).success) return NextResponse.json([], { status: 400 })
    return NextResponse.json(await getComments(articleId!))
}
export async function POST(req: Request) {
    try {
        const user = await requestUser(req)
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        const parsed = input.safeParse(await req.json())
        if (!parsed.success) return NextResponse.json({ error: 'Invalid comment' }, { status: 400 })
        const { articleId, body, parentId } = parsed.data
        const comment = await addComment(articleId, user.userId, body, 'news', parentId)
        revalidateTag(`comments-${articleId}`, { expire: 0 })
        return NextResponse.json(comment)
    } catch { return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 }) }
}
