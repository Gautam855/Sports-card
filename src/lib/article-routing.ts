export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.sportslnv.com')
    .replace(/\/+$/, '')
    .replace(/^https?:\/\/(?:www\.)?sportslnv\.com$/i, 'https://www.sportslnv.com')

export type ArticleSection = 'blog' | 'news'
type ArticleRoute = { slug: string; is_news?: boolean }

// These two sheet destinations use shorter slugs than the stored articles.
// Keep the records (and their IDs, comments and views) unchanged.
const publicSlugs = new Map([
    ['kazakhstan-vs-slovenia-prediction-match-preview-analysiskazakhstan-vs-slovenia-prediction-match-preview-analysis',
        'kazakhstan-vs-slovenia-prediction-match-preview-analysiskazakhstan-vs-slovenia'],
    ['most-home-runs-in-an-mlb-game-the-records-and-10-four-homer-games-to-remember',
        'most-home-runs-in-an-mlb-game-the-records'],
])
const storedSlugs = new Map(Array.from(publicSlugs, ([stored, visible]) => [visible, stored]))

export function articleSlug(slug: string) {
    return publicSlugs.get(slug) ?? slug
}

export function lookupSlugs(slug: string) {
    const stored = storedSlugs.get(slug)
    return stored ? [slug, stored] : [slug]
}

// This news destination currently has only a blog record. Prefer an exact
// match if a distinct news story is published later.
const fallbackArticles = new Map([
    ['saudi-arabia-saud-abdulhamid-misses-training', 'saudi-arabia-s-saud-abdulhamid-misses-training-after-passport-stolen'],
])

export function articleCandidates(slug: string) {
    const fallback = fallbackArticles.get(slug)
    return fallback ? [slug, fallback] : lookupSlugs(slug)
}

export function articleSection(article: ArticleRoute): ArticleSection {
    return article.is_news ? 'news' : 'blog'
}

export function articlePath(article: ArticleRoute) {
    return `/${articleSection(article)}/${articleSlug(article.slug)}`
}
