import 'server-only'
import { z } from 'zod'
import { database } from '@/lib/db-query'
import { revalidateTag } from 'next/cache'
export const articleInput = z.object({
    title: z.string().trim().min(2).max(500), slug: z.string().min(2).max(300).regex(/^[a-z0-9-]+$/),
    content: z.string().min(10).max(2_000_000), excerpt: z.string().max(5000).optional(),
    cover_image: z.string().max(4096).optional(), cover_alt: z.string().max(1000).optional(),
    meta_title: z.string().max(200).optional(), meta_description: z.string().max(1000).optional(),
    canonical_url: z.string().max(4096).optional(), og_image: z.string().max(4096).optional(),
    category_id: z.string().uuid().nullable().optional(), sport_id: z.string().uuid().nullable().optional(),
    status: z.enum(['draft', 'published', 'archived']).default('draft'),
    is_breaking: z.boolean().default(false), is_featured: z.boolean().default(false), is_editor_pick: z.boolean().default(false),
    read_time_mins: z.number().int().min(1).max(10000).optional(),
})
export async function saveArticle(body: unknown, userId: string, id?: string) {
    const payload = articleInput.parse(body)
    const existing = id ? await database.table('news').select('id, status, published_at').eq('id', id).maybeSingle() : null
    if (id && !existing?.data) throw new Error('Article not found')
    const values = { ...payload, updated_at: new Date().toISOString(), published_at: payload.status === 'published' ? existing?.data?.published_at || new Date().toISOString() : null }
    const query = id ? database.table('news').update(values).eq('id', id) : database.table('news').insert({ ...values, author_id: userId })
    const result = await query.select().single()
    if (result.error) throw result.error
    revalidateTag('news', { expire: 0 })
    return result.data
}
