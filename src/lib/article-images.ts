import 'server-only'
import { stat } from 'node:fs/promises'
import { storagePath } from './storage'
import type { News } from './types'

// Keep the database URLs intact while an old media library is being restored.
// Cache filesystem checks briefly, outside the persistent article data cache.
const availability = new Map<string, { expires: number; result: Promise<string | undefined> }>()
async function availableImage(url?: string): Promise<string | undefined> {
    if (!url?.startsWith('/uploads/')) return url
    const cached = availability.get(url)
    if (cached && cached.expires > Date.now()) return cached.result
    const result = (async () => {
        try {
            const segments = url.split('?')[0].slice('/uploads/'.length).split('/').map(decodeURIComponent)
            const filename = await storagePath('media', segments)
            return (await stat(/*turbopackIgnore: true*/ filename)).isFile() ? url : undefined
        } catch { return undefined }
    })()
    if (availability.size >= 1024) availability.delete(availability.keys().next().value!)
    availability.set(url, { expires: Date.now() + 5000, result })
    return result
}
export async function availableArticleImages(article: News): Promise<News> {
    const [cover_image, og_image, avatar_url] = await Promise.all([
        availableImage(article.cover_image), availableImage(article.og_image), availableImage(article.author?.avatar_url),
    ])
    return { ...article, cover_image, og_image, ...(article.author ? { author: { ...article.author, avatar_url } } : {}) }
}
export function availableArticleListImages(articles: News[]): Promise<News[]> {
    return Promise.all(articles.map(availableArticleImages))
}
