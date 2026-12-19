import type { News } from './types'
import { SITE_URL, articlePath, articleSection } from './article-routing'

const EDITOR = { name: 'Prince Gola', url: `${SITE_URL}/prince-gola` }
// "Sports Live" is the shared admin account, not a person.
const SHARED_ACCOUNTS = new Set(['sports live', 'sportslnv'])

export function articleAuthor(article: Pick<News, 'author'>): { name: string; url?: string } {
    const name = article.author?.display_name || article.author?.username
    return !name || SHARED_ACCOUNTS.has(name.trim().toLowerCase()) ? EDITOR : { name }
}

export function articleSchema(article: News) {
    const url = SITE_URL + articlePath(article)
    const section = articleSection(article)
    const image = article.cover_image || article.og_image
    return [
        {
            '@context': 'https://schema.org',
            '@type': section === 'news' ? 'NewsArticle' : 'BlogPosting',
            headline: article.title,
            description: article.excerpt || article.meta_description || article.title,
            image: image ? new URL(image, SITE_URL).href : undefined,
            datePublished: article.published_at,
            dateModified: article.updated_at || article.published_at,
            author: { '@type': 'Person', ...articleAuthor(article) },
            publisher: {
                '@type': 'Organization',
                name: 'SportsLNV',
                logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.png` },
            },
            mainEntityOfPage: { '@type': 'WebPage', '@id': url },
            wordCount: article.content ? article.content.replace(/<[^>]*>/g, '').split(/\s+/).length : undefined,
            articleSection: article.category?.name,
            inLanguage: 'en-US',
        },
        {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
                { '@type': 'ListItem', position: 2, name: section === 'news' ? 'News' : 'Blog', item: `${SITE_URL}/${section}` },
                { '@type': 'ListItem', position: 3, name: article.title, item: url },
            ],
        },
    ]
}
