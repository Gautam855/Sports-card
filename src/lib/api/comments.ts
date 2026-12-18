import 'server-only'
import { sql, transaction } from '@/lib/db'
import { unstable_cache } from 'next/cache'

const commentSelect = `c.*, c.body AS content, jsonb_build_object('id', p.id, 'username', COALESCE(p.username, 'anonymous'), 'display_name', COALESCE(p.display_name, p.username, 'Anonymous'), 'avatar_url', p.avatar_url) AS "user"`
export const getComments = (contentId: string, contentType = 'news') => unstable_cache(async () => {
    const { rows } = await sql(`SELECT ${commentSelect} FROM comments c LEFT JOIN profiles p ON p.id = c.user_id
        WHERE c.content_id = $1 AND c.content_type = $2 AND c.is_hidden = false ORDER BY c.created_at DESC LIMIT 100`, [contentId, contentType])
    return rows
}, [`comments-${contentId}-${contentType}`], { revalidate: 60, tags: ['comments', `comments-${contentId}`] })()

export async function addComment(contentId: string, userId: string, body: string, contentType = 'news', parentId: string | null = null) {
    return transaction(async client => {
        const article = await client.query("SELECT id FROM news WHERE id = $1 AND status = 'published' FOR SHARE", [contentId])
        if (!article.rowCount) throw new Error('Article not found')
        if (parentId) {
            const parent = await client.query('SELECT id FROM comments WHERE id = $1 AND content_id = $2 AND content_type = $3 AND is_hidden = false', [parentId, contentId, contentType])
            if (!parent.rowCount) throw new Error('Invalid parent comment')
        }
        const saved = await client.query('INSERT INTO comments (content_id, content_type, user_id, body, parent_id) VALUES ($1,$2,$3,$4,$5) RETURNING id', [contentId, contentType, userId, body, parentId])
        return (await client.query(`SELECT ${commentSelect} FROM comments c LEFT JOIN profiles p ON p.id = c.user_id WHERE c.id = $1`, [saved.rows[0].id])).rows[0]
    })
}
export async function toggleLike(contentId: string, userId: string, contentType = 'news') {
    if (!['news', 'comment'].includes(contentType)) throw new Error('Invalid content type')
    return transaction(async client => {
        const table = contentType === 'news' ? 'news' : 'comments'
        // Lock the target to serialize toggles, keeping reaction rows and counter consistent.
        const target = await client.query(`SELECT id FROM ${table} WHERE id = $1 AND ${table === 'news' ? "status = 'published'" : 'is_hidden = false'} FOR UPDATE`, [contentId])
        if (!target.rowCount) throw new Error('Content not found')
        const removed = await client.query('DELETE FROM reactions WHERE content_id = $1 AND user_id = $2 AND content_type = $3 RETURNING id', [contentId, userId, contentType])
        const liked = !removed.rowCount
        if (liked) await client.query("INSERT INTO reactions (content_id, user_id, content_type, reaction) VALUES ($1,$2,$3,'like')", [contentId, userId, contentType])
        const updated = await client.query(`UPDATE ${table} SET likes = GREATEST(0, COALESCE(likes, 0) + $1) WHERE id = $2 RETURNING likes`, [liked ? 1 : -1, contentId])
        return { liked, likes: updated.rows[0].likes }
    })
}
