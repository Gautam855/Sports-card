import { articlePath } from './article-routing'

type ArticleLike = {
    is_news?: boolean
    id?: string
    slug?: string
    href?: string
    url?: string
}

export function isExternalArticle(item: ArticleLike): boolean {
    return Boolean(item.id?.startsWith('serp-') && item.url)
}

export function getArticleHref(item: ArticleLike): string {
    if (item.href) return item.href
    if (isExternalArticle(item)) return item.url!
    if (item.slug) return articlePath({ slug: item.slug, is_news: item.is_news })
    return '#'
}

export function getArticleLinkProps(item: ArticleLike) {
    const external = isExternalArticle(item)
    return {
        href: getArticleHref(item),
        ...(external ? { target: '_blank' as const, rel: 'noopener noreferrer' } : {}),
    }
}
