import { connection } from 'next/server'
import type { Metadata } from 'next'
import dynamic from 'next/dynamic'
import {
    getFeaturedNews,
    getTrendingNews,
    getRealTimeNews,
    getNews,
    getEditorPicks,
    getBreakingNews,
} from '@/lib/api/news'
import { FeaturedHero } from '@/components/home/FeaturedHero'
import { siteJsonLd } from '@/lib/seo'
import { BreakingNewsStrip } from '@/components/home/BreakingNewsStrip'
import { articleSection, SITE_URL } from '@/lib/article-routing'
import type { News } from '@/lib/types'

// Below-fold sections — dynamic import keeps them out of the initial JS bundle
const TrendingStories = dynamic(() => import('@/components/home/TrendingStories').then(m => m.TrendingStories))
const LatestNewsTrendingSection = dynamic(() => import('@/components/home/LatestNewsTrendingSection').then(m => m.LatestNewsTrendingSection))
const LatestFromBlogSection = dynamic(() => import('@/components/home/LatestFromBlogSection').then(m => m.LatestFromBlogSection))
const ExploreSports = dynamic(() => import('@/components/home/ExploreSports').then(m => m.ExploreSports))
const PlayerSpotlight = dynamic(() => import('@/components/home/PlayerSpotlight').then(m => m.PlayerSpotlight))
const MostPopular = dynamic(() => import('@/components/home/MostPopular').then(m => m.MostPopular))
const NewsletterSection = dynamic(() => import('@/components/layout/NewsletterSection').then(m => m.NewsletterSection))

export const metadata: Metadata = {
    title: 'Sports News and Popular Sports Blogs',
    description:
        'Stay connected with sportslnv.com for most popular sports blogs on cricket, tennis, football and more. Get expert analysis, in-depth about breaking sports news.',
    alternates: {
        canonical: SITE_URL,
    },
    openGraph: {
        type: 'website',
        locale: 'en_US',
        url: SITE_URL,
        siteName: 'SportsLNV',
        title: 'Sports News and Popular Sports Blogs',
        description:
            'Stay connected with sportslnv.com for most popular sports blogs on cricket, tennis, football and more.',
        images: [{ url: '/og-default.jpg', width: 1200, height: 630, alt: 'SportsLNV' }],
    },
    twitter: {
        card: 'summary_large_image',
        site: '@SportsLNV',
        creator: '@SportsLNV',
        title: 'Sports News and Popular Sports Blogs',
        description: 'Stay connected with sportslnv.com for most popular sports blogs.',
    },
}

export const revalidate = 300

function dedupeArticles(articles: News[]): News[] {
    const seen = new Set<string>()
    return articles.filter((article) => {
        const key = article.slug || article.id
        if (seen.has(key)) return false
        seen.add(key)
        return true
    })
}

export default async function HomePage() {
    await connection()
    const [
        featuredResult,
        trendingResult,
        serpNewsResult,
        newsResult,
        blogResult,
        editorPicksResult,
        breakingResult,
    ] = await Promise.allSettled([
        getFeaturedNews(6),
        getTrendingNews(10),
        getRealTimeNews('top sports news today', 8),
        getNews({ section: 'news' }, { limit: 10 }),
        getNews({ section: 'blog' }, { limit: 10 }),
        getEditorPicks(4),
        getBreakingNews(6),
    ])

    const featured = (featuredResult.status === 'fulfilled' ? featuredResult.value : []) as News[]
    const trending = (trendingResult.status === 'fulfilled' ? trendingResult.value : []) as News[]
    const serpNews = (serpNewsResult.status === 'fulfilled' ? serpNewsResult.value : []) as News[]
    const news = newsResult.status === 'fulfilled' ? newsResult.value.data : []
    const latestBlogs = blogResult.status === 'fulfilled' ? blogResult.value.data : []
    const latest = [...news, ...latestBlogs].sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    const editorPicks = (editorPicksResult.status === 'fulfilled' ? editorPicksResult.value : []) as News[]
    const breaking = (breakingResult.status === 'fulfilled' ? breakingResult.value : []) as News[]

    const blogs = dedupeArticles([...featured, ...editorPicks, ...latestBlogs]).filter(item => articleSection(item) === 'blog').slice(0, 10)

    const heroArticles = dedupeArticles([...featured, ...serpNews, ...latest]).slice(0, 5)
    const trendingSidebar = dedupeArticles([...trending, ...latest, ...serpNews]).slice(0, 10)
    const popularArticles = trending.slice(0, 10)

    return (
        <div className="home-page flex flex-col">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }} />
            <h1 className="sr-only">SportsLNV: Sports News, Live Trackers and Explainers</h1>
            <FeaturedHero articles={heroArticles} />
            <BreakingNewsStrip news={breaking} />
            {trending.length > 0 && <TrendingStories stories={trending.slice(0, 10)} />}
            {news.length > 0 && <LatestNewsTrendingSection news={news} trending={trendingSidebar} />}
            <LatestFromBlogSection blogs={blogs} />
            <ExploreSports />
            {editorPicks.length > 0 && (
                <PlayerSpotlight spotlight={editorPicks[0]} editorsPicks={editorPicks.slice(1, 4)} />
            )}
            {popularArticles.length > 0 && <MostPopular articles={popularArticles} />}
            <NewsletterSection />
        </div>
    )
}
