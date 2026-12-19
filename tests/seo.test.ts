// Run with node --import tsx --test tests/seo.test.ts
import assert from 'node:assert/strict'
import test from 'node:test'
import { articlePath, lookupSlugs } from '../src/lib/article-routing'
import { getArticleHref } from '../src/lib/article-links'
import { landingCandidates, landingSlug, resolveLandingPage } from '../src/lib/landing-pages'
import { seoRedirects } from '../src/lib/seo-redirects'
import { articleAuthor, articleSchema } from '../src/lib/article-schema'
import landingPages from '../src/lib/sitemap-pages.json'

test('only the saved News flag determines section and internal article links', () => {
    const slug = 'sports-report'
    const legacy = { slug, canonical_url: '/news/sports-report', is_breaking: true, is_featured: true }
    assert.equal(articlePath(legacy), '/blog/sports-report')
    assert.equal(getArticleHref({ ...legacy, is_news: false }), '/blog/sports-report')
    assert.equal(articlePath({ slug, is_news: true }), '/news/sports-report')
    assert.equal(getArticleHref({ slug, is_news: true }), '/news/sports-report')
    assert.equal(getArticleHref({ id: 'serp-1', url: 'https://example.org/story' }), 'https://example.org/story')
})

test('shortened sheet destinations still resolve to the stored article', () => {
    const slug = 'most-home-runs-in-an-mlb-game-the-records-and-10-four-homer-games-to-remember'
    const target = articlePath({ slug, is_news: true })
    assert.equal(target, seoRedirects.get('/news/' + slug))
    assert.equal(target, '/news/most-home-runs-in-an-mlb-game-the-records')
    assert.ok(lookupSlugs(target.slice('/news/'.length)).includes(slug))
    assert.equal(articlePath({ slug: 'is-us-open-fan-week-free-what-you-can-actually-see', is_news: true }),
        '/news/is-us-open-fan-week-free-what-you-can-actually-see')
})

test('sheet destinations are local, unique and free of redirect cycles', () => {
    const unique = new Set(landingPages)
    assert.equal(unique.size, landingPages.length)
    assert.equal(unique.size, 892)
    assert.deepEqual(landingPages.filter(path => seoRedirects.has(path)), ['/ben-shelton'])
    for (const source of seoRedirects.keys()) {
        const visited = new Set<string>()
        let path = source
        while (seoRedirects.has(path)) {
            assert.ok(!visited.has(path), source)
            visited.add(path)
            path = seoRedirects.get(path)!
            assert.match(path, /^\/(?!\/)/)
        }
    }
})

test('short CMS paths use only matching published records and prefer exact slugs', () => {
    const requested = 'team-italy'
    const stored = 'team-italy-national-team'
    const legacy = { slug: stored, id: 1 }
    const exact = { slug: requested, id: 2 }
    assert.deepEqual(landingCandidates(requested), [requested, stored])
    assert.equal(resolveLandingPage(requested, []), null)
    assert.deepEqual(resolveLandingPage(requested, [legacy]), { slug: requested, id: 1 })
    assert.equal(landingSlug(stored, new Set([stored])), requested)
    assert.deepEqual(resolveLandingPage(requested, [legacy, exact]), exact)
    assert.deepEqual(resolveLandingPage(stored, [legacy, exact]), legacy)
    assert.equal(resolveLandingPage(stored, [exact]), null)
})

test('article schema names a person and matches the section', () => {
    const base = { id: '1', slug: 'a', title: 'A </script>', published_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-18T00:00:00.000Z' }
    const shared = { id: 'x', username: 'sports live', display_name: 'Sports Live' }
    assert.equal(articleAuthor({ author: shared }).name, 'Prince Gola')
    assert.equal(articleAuthor({ author: { id: 'y', username: 'faizan', display_name: 'Faizan' } }).name, 'Faizan')
    const [news, crumbs] = articleSchema({ ...base, is_news: true, author: shared }) as any[]
    assert.equal(news['@type'], 'NewsArticle')
    assert.equal(news.dateModified, base.updated_at)
    assert.equal(crumbs.itemListElement[1].name, 'News')
    assert.equal((articleSchema(base) as any[])[0]['@type'], 'BlogPosting')
})

test('the About page is reachable', () => {
    assert.ok(!seoRedirects.has('/about'))
})
