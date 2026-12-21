import { availableArticleImages, availableArticleListImages } from '@/lib/article-images'
import { database } from '@/lib/db-query'
import type { News, NewsFilters, PaginationParams, PaginatedResponse } from '@/lib/types'
import { getActiveKey, handleRateLimit } from './key-manager'
import { unstable_cache } from 'next/cache'
import { cache } from 'react'
import { permanentRedirect, notFound } from 'next/navigation'
import { articlePath, articleCandidates, type ArticleSection } from '@/lib/article-routing'

const ARTICLE_SELECT = `
  id, title, slug, is_news, excerpt, cover_image, cover_alt,
  views, likes, read_time_mins, published_at, updated_at, is_featured, is_breaking, is_editor_pick,
  author:profiles(id,username,display_name,avatar_url),
  category:news_categories(id,name,slug,color)
`

/** Uncached internal fetch for getNews */
async function _fetchNews(
    filters: NewsFilters = {},
    pagination: PaginationParams = {}
): Promise<PaginatedResponse<News>> {

    const { page = 1, limit = 12, sort = 'published_at', order = 'desc' } = pagination
    const offset = (page - 1) * limit

    let query = database
        .table('news')
        .select(ARTICLE_SELECT, { count: 'exact' })
        .eq('status', 'published')

    if (filters.section) query = query.eq('is_news', filters.section === 'news')
    if (filters.category) query = query.eq('category_id', filters.category)
    if (filters.featured) query = query.eq('is_featured', true)
    if (filters.breaking) query = query.eq('is_breaking', true)
    if (filters.author) query = query.eq('author_id', filters.author)

    const { data, error, count } = await query
        .order(sort, { ascending: order === 'asc' })
        .order('id')
        .range(offset, offset + limit - 1)

    if (error) {
        console.warn(`[getNews] ${error.message}`)
        return { data: [], count: 0, page, limit, total_pages: 0 }
    }

    return {
        data: (data ?? []) as unknown as News[],
        count: count ?? 0,
        page,
        limit,
        total_pages: Math.ceil((count ?? 0) / limit),
    }
}

export const getNews = async (filters: NewsFilters = {}, pagination: PaginationParams = {}) => {
    // Cache for 60 seconds across users
    const cacheKey = `news-${JSON.stringify(filters)}-${JSON.stringify(pagination)}`
    const result = await unstable_cache(
        () => _fetchNews(filters, pagination),
        [cacheKey],
        { revalidate: 60, tags: ['news'] }
    )()
    return { ...result, data: await availableArticleListImages(result.data) }
}

/** Explicit column select — avoids fetching unused columns and reduces database traffic */
const ARTICLE_DETAIL_SELECT = `
  id, title, slug, excerpt, content, cover_image, cover_alt, og_image,
  views, likes, read_time_mins, published_at, updated_at, is_featured, is_breaking,
  category_id, meta_title, meta_description, is_news,
  author:profiles(id,username,display_name,avatar_url,bio),
  category:news_categories(id,name,slug,color,emoji)
`

async function _fetchNewsBySlug(slug: string): Promise<News | null> {


    const { data, error } = await database
        .table('news')
        .select(ARTICLE_DETAIL_SELECT)
        .in('slug', articleCandidates(slug))
        .eq('status', 'published')

    if (error) throw error
    return (data?.find(row => row.slug === slug) ?? data?.[0] ?? null) as News | null
}

/** React cache deduplicates between generateMetadata and BlogDetailPage in the same request */
export const getNewsBySlug = cache(async (slug: string): Promise<News | null> => {
    const article = await unstable_cache(
        () => _fetchNewsBySlug(slug),
        [`news-slug-${slug}`],
        { revalidate: 600, tags: ['news', `news-${slug}`] }
    )()
    return article ? availableArticleImages(article) : null
})

export async function getSectionArticle(slug: string, section: ArticleSection) {
    const article = await getNewsBySlug(slug)
    if (!article) notFound()
    const path = articlePath(article)
    if (path !== `/${section}/${slug}`) permanentRedirect(path)
    return article
}

async function _fetchBreakingNews(limit: number): Promise<News[]> {


    const { data } = await database
        .table('news')
        .select(`
          id, title, slug, is_news, excerpt, cover_image, cover_alt,
          published_at,
          category:news_categories(name,slug,color)
        `)
        .eq('status', 'published')
        .eq('is_news', true)
        .eq('is_breaking', true)
        .order('published_at', { ascending: false })
        .limit(limit)

    return (data ?? []) as unknown as News[]
}

export const getBreakingNews = async (limit = 5): Promise<News[]> => {
    const articles = await unstable_cache(
        () => _fetchBreakingNews(limit),
        [`breaking-news-${limit}`],
        { revalidate: 120, tags: ['news'] }
    )()
    return availableArticleListImages(articles)
}

async function _fetchFeaturedNews(limit: number): Promise<News[]> {


    const { data } = await database
        .table('news')
        .select(ARTICLE_SELECT)
        .eq('status', 'published')
        .eq('is_featured', true)
        .order('published_at', { ascending: false })
        .limit(limit)

    return (data ?? []) as unknown as News[]
}

export const getFeaturedNews = async (limit = 6): Promise<News[]> => {
    const articles = await unstable_cache(
        () => _fetchFeaturedNews(limit),
        [`featured-news-${limit}`],
        { revalidate: 120, tags: ['news'] }
    )()
    return availableArticleListImages(articles)
}

async function _fetchTrendingNews(limit: number): Promise<News[]> {

    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - 7)

    const { data } = await database
        .table('news')
        .select(`
          id, title, slug, is_news, cover_image, cover_alt, views, likes, published_at,
          category:news_categories(name,slug,color)
        `)
        .eq('status', 'published')
        .gte('published_at', cutoff.toISOString())
        .order('views', { ascending: false })
        .limit(limit)

    return (data ?? []) as unknown as News[]
}

export const getTrendingNews = async (limit = 8): Promise<News[]> => {
    const articles = await unstable_cache(
        () => _fetchTrendingNews(limit),
        [`trending-news-${limit}`],
        { revalidate: 180, tags: ['news'] }
    )()
    return availableArticleListImages(articles)
}

async function _fetchEditorPicks(limit: number): Promise<News[]> {


    const { data } = await database
        .table('news')
        .select(ARTICLE_SELECT)
        .eq('status', 'published')
        .eq('is_editor_pick', true)
        .order('published_at', { ascending: false })
        .limit(limit)

    return (data ?? []) as unknown as News[]
}

export const getEditorPicks = async (limit = 4): Promise<News[]> => {
    const articles = await unstable_cache(
        () => _fetchEditorPicks(limit),
        [`editor-picks-${limit}`],
        { revalidate: 180, tags: ['news'] }
    )()
    return availableArticleListImages(articles)
}

/** Featured + editor picks + latest articles for home blog section */
export async function getHomeBlogs(
    limit = 6,
    prefetchedArticles?: { featured?: News[]; editorPicks?: News[]; latest?: News[] }
): Promise<News[]> {
    let featured = prefetchedArticles?.featured
    let editorPicks = prefetchedArticles?.editorPicks
    let latest = prefetchedArticles?.latest

    if (!featured || !editorPicks || !latest) {
        const [f, e, l] = await Promise.all([
            featured ? Promise.resolve(featured) : getFeaturedNews(limit),
            editorPicks ? Promise.resolve(editorPicks) : getEditorPicks(limit),
            latest ? Promise.resolve(latest) : getNews({ section: 'blog' }, { limit, sort: 'published_at', order: 'desc' }).then(r => r.data),
        ])
        featured = f
        editorPicks = e
        latest = l
    }

    const seen = new Set<string>()
    const combined: News[] = []

    for (const article of [...featured, ...editorPicks, ...latest]) {
        if (article.is_news || seen.has(article.id)) continue
        seen.add(article.id)
        combined.push(article)
        if (combined.length >= limit) break
    }

    return combined
}

async function _fetchRelatedNews(newsId: string, isNews: boolean, categoryId?: string, limit = 4): Promise<News[]> {


    let query = database
        .table('news')
        .select('id, title, slug, is_news, cover_image, cover_alt, published_at, category:news_categories(name,slug)')
        .eq('status', 'published')
        .eq('is_news', isNews)
        .neq('id', newsId)

    if (categoryId) query = query.eq('category_id', categoryId)

    const { data } = await query
        .order('published_at', { ascending: false })
        .limit(limit)

    return (data ?? []) as unknown as News[]
}

export const getRelatedNews = async (article: News, limit = 4): Promise<News[]> => {
    const { id, category_id, is_news = false } = article
    const articles = await unstable_cache(
        () => _fetchRelatedNews(id, is_news, category_id, limit),
        [`related-news-${id}-${is_news}-${category_id || 'none'}-${limit}`],
        { revalidate: 300, tags: ['news'] }
    )()
    return availableArticleListImages(articles)
}

function buildIlikePattern(query: string): string {
    return `%${query.replace(/"/g, '""')}%`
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
            return words.every((word) => haystack.includes(word))
        })
        .slice(0, limit)
}

async function fetchRecentArticles(limit: number): Promise<News[]> {

    const { data } = await database
        .table('news')
        .select(ARTICLE_SELECT)
        .eq('status', 'published')
        .order('published_at', { ascending: false })
        .limit(Math.max(limit, 40))

    return availableArticleListImages((data ?? []) as unknown as News[])
}

export async function searchNews(query: string, limit = 20): Promise<News[]> {

    const trimmed = query.trim()
    if (!trimmed) return []

    const pattern = buildIlikePattern(trimmed)

    const { data, error } = await database
        .table('news')
        .select(ARTICLE_SELECT)
        .eq('status', 'published')
        .whereAny([['title', 'ILIKE', pattern], ['excerpt', 'ILIKE', pattern]])
        .order('published_at', { ascending: false })
        .limit(limit)

    if (!error && data && data.length > 0) {
        return availableArticleListImages(data as unknown as News[])
    }

    const { data: titleOnly } = await database
        .table('news')
        .select(ARTICLE_SELECT)
        .eq('status', 'published')
        .ilike('title', pattern)
        .order('published_at', { ascending: false })
        .limit(limit)

    if (titleOnly && titleOnly.length > 0) {
        return availableArticleListImages(titleOnly as unknown as News[])
    }

    const recent = await fetchRecentArticles(limit)
    const inMemory = filterArticlesInMemory(recent, trimmed, limit)
    if (inMemory.length > 0) return inMemory

    return recent.slice(0, limit)
}

export async function searchFeaturedBlogs(query: string, limit = 4): Promise<News[]> {

    const trimmed = query.trim()
    if (!trimmed) return []

    const pattern = buildIlikePattern(trimmed)

    const { data } = await database
        .table('news')
        .select(ARTICLE_SELECT)
        .eq('status', 'published')
        .eq('is_news', false)
        .eq('is_featured', true)
        .whereAny([['title', 'ILIKE', pattern], ['excerpt', 'ILIKE', pattern]])
        .order('published_at', { ascending: false })
        .limit(limit)

    if (data && data.length > 0) {
        return availableArticleListImages(data as unknown as News[])
    }

    const { data: featuredRecent } = await database
        .table('news')
        .select(ARTICLE_SELECT)
        .eq('status', 'published')
        .eq('is_news', false)
        .eq('is_featured', true)
        .order('published_at', { ascending: false })
        .limit(limit)

    if (!featuredRecent?.length) return []

    return availableArticleListImages(filterArticlesInMemory(featuredRecent as unknown as News[], trimmed, limit))
}

export async function getRecentArticles(limit = 8): Promise<News[]> {
    return fetchRecentArticles(limit)
}

/** Fetch real-time news from SerpApi (Google News) with auto key rotation — cached for 30 minutes */
export const getRealTimeNews = (query: string = "international sports news", limit: number = 10): Promise<News[]> => {
    return unstable_cache(
        () => _fetchSerpApi(query, limit, false),
        [`serpapi-${query}-${limit}`],
        { revalidate: 1800, tags: ['serpapi'] }
    )()
}

async function _fetchSerpApi(query: string, limit: number, _retried: boolean): Promise<News[]> {
    const apiKey = await getActiveKey('serpapi')
    if (!apiKey) {
        console.warn("[getRealTimeNews] No SERPAPI_KEY configured (SERPAPI_KEY_1, SERPAPI_KEY_2, ...)")
        return []
    }

    try {
        const searchTerms = `${query} US UK international`
        const url = `https://serpapi.com/search.json?engine=google_news&q=${encodeURIComponent(searchTerms)}&api_key=${apiKey}&gl=us&hl=en`

        const res = await fetch(url, { next: { revalidate: 3600 } })

        if ((res.status === 429 || res.status === 403) && !_retried) {
            console.warn(`[SerpApi] Rate limited (${res.status}), rotating key...`)
            const rotated = await handleRateLimit('serpapi')
            if (rotated) {
                return _fetchSerpApi(query, limit, true)
            }
        }

        if (!res.ok) {
            return []
        }

        const json = await res.json()
        const results = json.news_results || []

        // Use deterministic IDs for cache stability (no Math.random/Date.now)
        return results.slice(0, limit).map((n: any, i: number) => ({
            id: `serp-${i}-${(n.link || '').slice(-12).replace(/\W/g, '')}`,
            slug: `serp-news-${i}`,
            url: n.link,
            title: n.title,
            excerpt: n.snippet || n.source?.name || '',
            cover_image: n.thumbnail || '/images/news-placeholder.jpg',
            cover_alt: n.title,
            published_at: n.date || new Date().toISOString(),
            is_breaking: false,
            is_featured: false,
            views: 0,
            likes: 0,
            read_time_mins: 3,
            author: {
                id: `author-${i}`,
                username: n.source?.name?.toLowerCase().replace(/\s+/g, '-'),
                display_name: n.source?.name || 'News Source'
            },
            category: { id: 'realtime', name: "Real-time", slug: 'real-time', color: '#3b82f6' },
        }))
    } catch (error) {
        console.error("[getRealTimeNews] Error:", error)
        return []
    }
}
