import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { articlePath, SITE_URL } from '@/lib/article-routing'

function xml(value: string) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

type Row = { slug: string; is_news: boolean; title: string; published_at: string }

/** Google News sitemap: news stories published in the last 48 hours (max 1,000). */
export async function GET() {
    const { rows } = await sql<Row>(
        `SELECT slug, is_news, title, published_at FROM news
         WHERE status = 'published' AND is_news = true
           AND published_at > NOW() - INTERVAL '48 hours'
         ORDER BY published_at DESC LIMIT 1000`
    )
    const urls = rows.map(r => `
  <url>
    <loc>${xml(SITE_URL + articlePath(r))}</loc>
    <news:news>
      <news:publication><news:name>SportsLNV</news:name><news:language>en</news:language></news:publication>
      <news:publication_date>${new Date(r.published_at).toISOString()}</news:publication_date>
      <news:title>${xml(r.title)}</news:title>
    </news:news>
  </url>`).join('')
    return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${urls}
</urlset>`, {
        headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=600, s-maxage=600' },
    })
}

export const dynamic = 'force-dynamic'
