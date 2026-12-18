import { NextResponse } from 'next/server'
import { searchNews, getRecentArticles, getRealTimeNews } from '@/lib/api/news'
import { articlePath, articleSection } from '@/lib/article-routing'
import type { News } from '@/lib/types'

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
    ])
}

function mapArticle(a: News) {
    return {
        id: a.id,
        title: a.title,
        slug: a.slug,
        excerpt: a.excerpt,
        cover_image: a.cover_image,
        published_at: a.published_at,
        category: a.category,
        href: articlePath(a),
    }
}

const BLOG_HINTS = new Set(['blog', 'blogs', 'article', 'articles', 'editorial', 'editorials'])
const NEWS_HINTS = new Set(['news', 'latest', 'breaking', 'sport', 'sports'])

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url)
    const q = searchParams.get('q')?.trim() ?? ''

    if (q.length < 2) {
        return NextResponse.json({ news: [], blogs: [], highlights: [], liveNews: [] })
    }

    const qLower = q.toLowerCase()

    // Fast DB search first
    let articles = await searchNews(q, 10)

    // Keyword shortcuts — "blog", "news", etc. should still return content
    if (articles.length === 0) {
        const recent = await getRecentArticles(12)
        if (BLOG_HINTS.has(qLower)) {
            articles = recent
        } else if (NEWS_HINTS.has(qLower)) {
            articles = recent
        } else {
            articles = filterArticlesInMemory(recent, q, 10)
        }
    }

    const news = articles.filter(a => articleSection(a) === 'news').slice(0, 6).map(mapArticle)
    const blogs = articles.filter(a => articleSection(a) === 'blog').slice(0, 6).map(mapArticle)

    // External sources with timeout so search doesn't hang
    const [serpNews] = await Promise.all([
        withTimeout(getRealTimeNews(q, 6), 5000, []),
    ])

    const liveNews = serpNews.slice(0, 4).map((a) => ({
        id: a.id,
        title: a.title,
        excerpt: a.excerpt,
        cover_image: a.cover_image,
        published_at: a.published_at,
        href: (a as News & { url?: string }).url ?? '#',
        external: true,
    }))

    if (!news.length && !blogs.length && !liveNews.length) {
        for (const article of await getRecentArticles(6)) {
            const section = articleSection(article) === 'news' ? news : blogs
            if (section.length < 6) section.push(mapArticle(article))
        }
    }

    return NextResponse.json({ news, blogs, highlights: [], liveNews })
}

function filterArticlesInMemory(articles: News[], query: string, limit: number): News[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return articles.slice(0, limit)

    return articles
        .filter((a) => {
            const categoryName =
                typeof a.category === 'object' && a.category !== null && 'name' in a.category
                    ? (a.category as { name: string }).name
                    : ''
            const haystack = `${a.title} ${a.excerpt ?? ''} ${categoryName}`.toLowerCase()
            return words.some((word) => haystack.includes(word))
        })
        .slice(0, limit)
}
