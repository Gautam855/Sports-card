import { NextResponse } from 'next/server'
import { FILLER_MARKER, MIN_INDEXABLE_WORDS } from '@/lib/seo'
import { sql } from '@/lib/db'
import { articlePath, SITE_URL } from '@/lib/article-routing'
import { seoRedirects } from '@/lib/seo-redirects'
import { landingSlug } from '@/lib/landing-pages'
import landingPages from '@/lib/sitemap-pages.json'

const insertAfter = '/blog/england-vs-dr-congo-live-stream-tv-channels-kick-off-guide'

function xml(value: string) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

type Page = { slug: string; updated_at?: string }
type Article = Page & { is_news: boolean }

function buildSitemap(articles: Article[], pages: Page[]) {
    const seen = new Set<string>()
    function url(path: string, lastmod?: string, priority = 0.7, changefreq = 'weekly') {
        if (seen.has(path) || seoRedirects.has(path)) return ''
        seen.add(path)
        return `
  <url>
    <loc>${xml(SITE_URL + path)}</loc>${lastmod ? `\n    <lastmod>${xml(lastmod)}</lastmod>` : ''}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`
    }

    const staticPages = [
        url('/', undefined, 1.0, 'daily'),
        url('/news', undefined, 0.9, 'hourly'),
        url('/blog', undefined, 0.9, 'hourly'),
        url('/highlights', undefined, 0.8, 'daily'),
        url('/sports/football', undefined, 0.8, 'daily'),
        url('/sports/cricket', undefined, 0.8, 'daily'),
        url('/sports/basketball', undefined, 0.8, 'daily'),
        url('/sports/tennis', undefined, 0.8, 'daily'),
        url('/sports/rugby', undefined, 0.8, 'daily'),
        url('/sports/baseball', undefined, 0.8, 'daily'),
        url('/sports/f1', undefined, 0.8, 'daily'),
        url('/sports/nfl', undefined, 0.8, 'daily'),
        url('/sports/nba', undefined, 0.8, 'daily'),
        url('/sports/mlb', undefined, 0.8, 'daily'),
        url('/sports/olympics', undefined, 0.8, 'daily'),
        url('/sports/fifa', undefined, 0.8, 'daily'),
        url('/sports', undefined, 0.8, 'daily'),
        url('/contact', undefined, 0.7, 'monthly'),
        url('/privacy', undefined, 0.5, 'monthly'),
        url('/terms', undefined, 0.5, 'monthly'),
        url('/disclaimer', undefined, 0.5, 'monthly'),
        url('/correction-policy', undefined, 0.5, 'monthly'),
    ]

    // Keep published CMS pages even when they are absent from the spreadsheet.
    // Listed pages appear in sheet order as soon as they are published.
    const published = new Set(pages.map(page => page.slug))
    const otherPages = new Map(pages.map(page => ['/' + landingSlug(page.slug, published), page]))
    const listed: string[] = []
    for (const path of landingPages) {
        const page = otherPages.get(path)
        if (!page) continue
        listed.push(url(path, page.updated_at))
        otherPages.delete(path)
    }
    const entries = [...staticPages]
    for (const [path, page] of otherPages) entries.push(url(path, page.updated_at))
    for (const article of articles) {
        const path = articlePath(article)
        entries.push(url(path, article.updated_at, 0.8))
        if (path === insertAfter) entries.push(...listed.splice(0))
    }
    entries.push(...listed)

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  ${entries.filter(Boolean).join('\n')}
</urlset>`
}

export async function GET() {
    // These are direct PostgreSQL reads, with no REST row limit. Fail the request
    // rather than caching a partial sitemap if either query fails.
    const [articles, pages] = await Promise.all([
        sql<Article>("SELECT slug, is_news, updated_at FROM news WHERE status = 'published' ORDER BY updated_at DESC, slug"),
        // Thin and filler-template pages are noindexed (see isThinPage), so keep them out of the sitemap too.
        sql<Page>(
            `SELECT slug, updated_at FROM custom_pages
             WHERE status = 'published'
               AND position($1 in html_content) = 0
               AND coalesce(array_length(regexp_split_to_array(trim(regexp_replace(regexp_replace(html_content, '<(script|style)[^>]*>.*?</\\1>', ' ', 'gis'), '<[^>]*>', ' ', 'g')), '\\s+'), 1), 0) >= $2
             ORDER BY updated_at DESC, slug`,
            [FILLER_MARKER, MIN_INDEXABLE_WORDS]
        ),
    ])
    return new NextResponse(buildSitemap(articles.rows, pages.rows), {
        headers: {
            'Content-Type': 'application/xml',
            'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
        },
    })
}

export const dynamic = 'force-dynamic'
