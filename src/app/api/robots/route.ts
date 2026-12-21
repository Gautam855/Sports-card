import { SITE_URL } from '@/lib/article-routing'
import { NextResponse } from 'next/server'

export function GET() {
    const disallow = `Allow: /
Disallow: /admin/
Disallow: /api/
Disallow: /profile/settings
Disallow: /login
Disallow: /register`

    // Googlebot and Bingbot obey only their own group, so each group repeats
    // the Disallow lines. Google ignores Crawl-delay; Bing honours it.
    const content = `User-agent: *
${disallow}

User-agent: Googlebot
${disallow}

User-agent: Bingbot
${disallow}
Crawl-delay: 2

Sitemap: ${SITE_URL}/sitemap.xml
Sitemap: ${SITE_URL}/news-sitemap.xml`

    return new NextResponse(content, {
        headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=86400' },
    })
}
