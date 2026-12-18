import { NextResponse, type NextRequest } from 'next/server'
import { SITE_URL } from './lib/article-routing'
import { seoRedirects } from './lib/seo-redirects'

// Next excludes /_next from next.config redirects. Match only the three
// retired font files so current bundles and fonts bypass the proxy.
export function proxy(request: NextRequest) {
    const destination = seoRedirects.get(request.nextUrl.pathname)
    if (!destination) return NextResponse.next()
    return NextResponse.redirect(new URL(destination + request.nextUrl.search, SITE_URL), 301)
}

export const config = {
    matcher: [
        '/_next/static/immutable/media/Geist_Variable-s.p.111odzyf_79w_.woff2',
        '/_next/static/immutable/media/0c89a48fa5027cee-s.p.1ii7211jqpzi_.woff2',
        '/_next/static/media/GeistMono_Variable.p.42jdkyb02hb3d.woff2',
    ],
}
