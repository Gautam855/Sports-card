import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { articlePath, SITE_URL } from '@/lib/article-routing'

function xml(value: string) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

type Row = { slug: string; is_news: boolean; title: string; excerpt: string | null; cover_image: string | null; published_at: string }

/** RSS 2.0 feed of the 50 latest articles (news and blog). Served at /feed and /rss.xml. */
export async function GET() {
    const { rows } = await sql<Row>(
        `SELECT slug, is_news, title, excerpt, cover_image, published_at FROM news
         WHERE status = 'published' ORDER BY published_at DESC LIMIT 50`
    )
    const items = rows.map(r => {
        const link = SITE_URL + articlePath(r)
        const image = r.cover_image ? new URL(r.cover_image, SITE_URL).href : ''
        return `
    <item>
      <title>${xml(r.title)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="true">${xml(link)}</guid>
      <pubDate>${new Date(r.published_at).toUTCString()}</pubDate>${r.excerpt ? `\n      <description>${xml(r.excerpt)}</description>` : ''}${image ? `\n      <enclosure url="${xml(image)}" type="image/${image.endsWith('.png') ? 'png' : image.endsWith('.webp') ? 'webp' : 'jpeg'}" length="0"/>` : ''}
    </item>`
    }).join('')
    return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>SportsLNV</title>
    <link>${SITE_URL}/</link>
    <description>Sports news, live trackers and explainers from SportsLNV.</description>
    <language>en</language>
    <atom:link href="${SITE_URL}/feed" rel="self" type="application/rss+xml"/>${items}
  </channel>
</rss>`, {
        headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=600, s-maxage=600' },
    })
}

export const dynamic = 'force-dynamic'
