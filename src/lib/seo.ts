import { SITE_URL, articlePath } from '@/lib/article-routing'
import type { News } from '@/lib/types'

/** Editor credited on articles whose author is a shared/generic account. */
export const EDITOR = {
    name: 'Prince Gola',
    jobTitle: 'Editor',
    url: `${SITE_URL}/prince-gola`,
}

const GENERIC_AUTHORS = new Set(['sports live', 'sportslnv', 'sportslnv expert', 'admin', 'sports lnv'])

/** Real person shown in the byline and in Article schema. */
export function articleAuthor(article: Pick<News, 'author'>) {
    const name = article.author?.display_name || article.author?.username || ''
    if (!name || GENERIC_AUTHORS.has(name.trim().toLowerCase())) return EDITOR
    return { name, jobTitle: undefined as string | undefined, url: undefined as string | undefined }
}

/**
 * The root layout adds " | SportsLNV" to every title. Stored meta titles often
 * already end with the brand, which produced "X | SportsLNV | SportsLNV".
 */
export function brandedTitle(title: string) {
    const clean = title.replace(/(\s*[|–—-]\s*Sports\s?LNV)+\s*$/i, '').trim()
    return clean || title
}

export const ORGANIZATION_ID = `${SITE_URL}/#organization`

export const siteJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'NewsMediaOrganization',
            '@id': ORGANIZATION_ID,
            name: 'SportsLNV',
            url: `${SITE_URL}/`,
            logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.png` },
            email: 'editorial@sportslnv.com',
            correctionsPolicy: `${SITE_URL}/correction-policy`,
            sameAs: [
                'https://www.facebook.com/sportslnvhub/',
                'https://twitter.com/sportslnv',
                'https://www.instagram.com/sportslnvhub/',
                'https://www.youtube.com/@sportslnvhub',
            ],
        },
        {
            '@type': 'WebSite',
            '@id': `${SITE_URL}/#website`,
            url: `${SITE_URL}/`,
            name: 'SportsLNV',
            publisher: { '@id': ORGANIZATION_ID },
            inLanguage: 'en',
        },
    ],
}

/** NewsArticle for /news, BlogPosting for /blog. Dates and image are absolute and real. */
export function articleJsonLd(article: News & { updated_at?: string }) {
    const url = SITE_URL + articlePath(article)
    const author = articleAuthor(article)
    const image = article.cover_image || article.og_image
    return {
        '@context': 'https://schema.org',
        '@type': article.is_news ? 'NewsArticle' : 'BlogPosting',
        headline: article.title.slice(0, 110),
        description: article.meta_description || article.excerpt || article.title,
        image: image ? [new URL(image, SITE_URL).href] : undefined,
        datePublished: article.published_at,
        dateModified: article.updated_at || article.published_at,
        author: {
            '@type': 'Person',
            name: author.name,
            ...(author.url ? { url: author.url } : {}),
            ...(author.jobTitle ? { jobTitle: author.jobTitle } : {}),
        },
        publisher: {
            '@type': 'Organization',
            '@id': ORGANIZATION_ID,
            name: 'SportsLNV',
            logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.png` },
        },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        wordCount: article.content ? article.content.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length : undefined,
        articleSection: article.category?.name,
        inLanguage: 'en',
    }
}

export function breadcrumbJsonLd(items: { name: string; path?: string }[]) {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: item.name,
            ...(item.path !== undefined ? { item: SITE_URL + item.path } : {}),
        })),
    }
}

/** Visible words in stored HTML (used to keep empty CMS pages out of the index). */
export function visibleWordCount(html: string) {
    return html
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&[a-z#0-9]+;/gi, ' ')
        .split(/\s+/)
        .filter(Boolean).length
}

/** Sentence that marks the auto-generated filler template used on hundreds of CMS pages. */
export const FILLER_MARKER = 'useful subject for fans'

/** CMS pages under this many visible words, or built from the filler template, are noindexed and left out of the sitemap. */
export const MIN_INDEXABLE_WORDS = 300

export function isThinPage(html: string) {
    return visibleWordCount(html) < MIN_INDEXABLE_WORDS || html.includes(FILLER_MARKER)
}
