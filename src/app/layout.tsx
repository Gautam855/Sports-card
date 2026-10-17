import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import dynamic from 'next/dynamic'
import { GeistSans } from 'geist/font/sans'
import { Space_Grotesk } from 'next/font/google'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { AuthProvider } from '@/components/providers/AuthProvider'
import { BreakingNewsTicker } from '@/components/layout/BreakingNewsTicker'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import '../globals.css'
import { getPublicClient } from '@/lib/supabase/public'
import { unstable_cache } from 'next/cache'

// Lazy-loaded client components — not needed for initial paint
const MobileNav = dynamic(() => import('@/components/layout/MobileNav').then(m => m.MobileNav))
const DynamicScripts = dynamic(() => import('@/components/seo/DynamicScripts').then(m => m.DynamicScripts))
const LazyToaster = dynamic(() => import('sonner').then(m => m.Toaster))

const spaceGrotesk = Space_Grotesk({
    subsets: ['latin'],
    variable: '--font-space-grotesk',
    display: 'swap',
})

const getLayoutMetaScripts = unstable_cache(
    async () => {
        try {
            const supabase = getPublicClient()
            const { data } = await supabase
                .from('site_scripts')
                .select('slug, script_type, content, attributes')
                .eq('is_active', true)
                .in('script_type', ['meta'])
                .order('priority', { ascending: true })
            return data ?? []
        } catch {
            return []
        }
    },
    ['layout-meta-scripts'],
    { revalidate: 300, tags: ['site-scripts'] }
)

export async function generateMetadata(): Promise<Metadata> {
    // Fetch dynamic meta tags from database
    let dynamicOther: Record<string, string>[] = []
    let googleVerification: string | undefined = process.env.GOOGLE_SITE_VERIFICATION
    try {
        const data = await getLayoutMetaScripts()
        if (data) {
            for (const s of data) {
                if (s.attributes?.name === 'google-site-verification') {
                    googleVerification = s.content
                } else if (s.attributes?.name || s.attributes?.property) {
                    dynamicOther.push({
                        ...(s.attributes || {}),
                        content: s.content,
                    })
                }
            }
        }
    } catch {
        // Don't break the site if DB is unreachable
    }

    return {
        metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.sportslnv.com'),
        title: {
            default: 'SportsLNV — Sports News & Blogs',
            template: '%s | SportsLNV',
        },
        description:
            'Get breaking sports news, expert analysis, player stories and premium sports blogs for Football, Cricket, Basketball, Tennis and more.',
        keywords: [
            'sports news',
            'sports blog',
            'football news', 'cricket news', 'basketball news',
            'sports analysis', 'breaking sports news',
        ],
        authors: [{ name: 'SportsLNV' }],
        creator: 'SportsLNV',
        publisher: 'SportsLNV Media',
        robots: {
            index: true,
            follow: true,
            googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
        },
        verification: {
            google: googleVerification,
        },
        other: Object.fromEntries(
            dynamicOther.map(m => [m.name || m.property || 'custom', m.content])
        ),
    }
}

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 5,
    themeColor: '#2563eb',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html
            lang="en"
            suppressHydrationWarning
            className={`${GeistSans.variable} ${spaceGrotesk.variable}`}
        >
            <head>
                {/* DNS prefetch for third-party origins to avoid unused preconnect warnings */}
                <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
                <link rel="dns-prefetch" href="https://pagead2.googlesyndication.com" />
                <link rel="dns-prefetch" href="https://googleads.g.doubleclick.net" />
                <link rel="dns-prefetch" href="https://connect.facebook.net" />
                <script
                    dangerouslySetInnerHTML={{
                        __html: `(function(){var o=console.error;console.error=function(){var a=arguments[0];if(typeof a==='string'&&(a.indexOf('adsbygoogle')!==-1||a.indexOf('TagError')!==-1))return;o.apply(console,arguments);};window.addEventListener('error',function(e){if(e&&(e.message&&(e.message.indexOf('adsbygoogle')!==-1||e.message.indexOf('TagError')!==-1)||(e.filename&&e.filename.indexOf('pagead')!==-1))){e.preventDefault();e.stopImmediatePropagation();return true;}},true);})();`,
                    }}
                />
            </head>
            <body className="bg-white font-sans antialiased overflow-x-hidden flex flex-col min-h-dvh" suppressHydrationWarning>
                {/* Google Tag Manager (noscript) - rendered via innerHTML to prevent React #418 hydration mismatch */}
                <noscript
                    dangerouslySetInnerHTML={{
                        __html: `<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-NZG52CQZ" height="0" width="0" style="display:none;visibility:hidden"></iframe>`,
                    }}
                />
                {/* Meta Pixel Code (noscript) */}
                <noscript
                    dangerouslySetInnerHTML={{
                        __html: `<img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=3296516970531633&ev=PageView&noscript=1" alt="" />`,
                    }}
                />
                <QueryProvider>
                    <AuthProvider>
                        <BreakingNewsTicker />
                        <Header />
                        <main className="flex-1" data-google-auto-ad="false">
                            {children}
                        </main>
                        <Footer />
                        <MobileNav />
                        <LazyToaster
                            position="top-right"
                            toastOptions={{
                                classNames: {
                                    toast: 'bg-card border-border text-foreground',
                                    error: 'border-red-500/50',
                                    success: 'border-green-500/50',
                                },
                            }}
                        />
                    </AuthProvider>
                </QueryProvider>
                <DynamicScripts />

                {/* Google Tag Manager - lazyOnload stops main-thread competition during initial paint */}
                <Script
                    id="gtm-init"
                    strategy="lazyOnload"
                    dangerouslySetInnerHTML={{
                        __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-NZG52CQZ');`
                    }}
                />

                {/* Google AdSense - lazyOnload & data-page-level-ads="false" prevents CLS from uncontrolled auto-ads */}
                <Script
                    id="adsbygoogle-sdk"
                    src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4573815949018090"
                    crossOrigin="anonymous"
                    strategy="lazyOnload"
                    data-page-level-ads="false"
                />

                {/* Meta Pixel Code - lazyOnload eliminates CPU contention during page load */}
                <Script
                    id="meta-pixel"
                    strategy="lazyOnload"
                    dangerouslySetInnerHTML={{
                        __html: `!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '3296516970531633');
fbq('track', 'PageView');`
                    }}
                />

                {/* LaraPush Push Notifications - Only load in production and avoid localhost SecurityError */}
                {process.env.NODE_ENV === 'production' && (
                    <>
                        <Script
                            id="larapush-sdk"
                            src="https://cdn.larapush.com/scripts/popup-4.0.0.min.js"
                            strategy="lazyOnload"
                        />
                        <Script
                            id="larapush-init"
                            strategy="lazyOnload"
                            dangerouslySetInnerHTML={{
                                __html: `function LoadLaraPush(){
                                    if (typeof window === "undefined") return;
                                    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") return;
                                    if (typeof LaraPush === "function") {
                                        var cfg = JSON.parse(atob('eyJmaXJlYmFzZUNvbmZpZyI6eyJwcm9qZWN0SWQiOiJzcG9ydHNsbnYiLCJtZXNzYWdpbmdTZW5kZXJJZCI6IjQyODY3NTkxNDczNCIsImFwcElkIjoiMTo0Mjg2NzU5MTQ3MzQ6d2ViOmVjOTFhNWRkY2I2NGY4MTUyZTRjZmYiLCJhcGlLZXkiOiJBSXphU3lDN0pfMVJfWk9BMlV0RFBTMVkxeFdOcm03TjIyd2plU3MifSwiZG9tYWluIjoid3d3LnNwb3J0c2xudi5jb20iLCJzaXRlX3VybCI6Imh0dHBzOlwvXC93d3cuc3BvcnRzbG52LmNvbVwvIiwiYXBpX3VybCI6Imh0dHBzOlwvXC9zdG9ja3N0Yml0LmxhcmFwdS5zaFwvYXBpXC90b2tlbiIsInNlcnZpY2VXb3JrZXIiOiJodHRwczpcL1wvd3d3LnNwb3J0c2xudi5jb21cL2ZpcmViYXNlLW1lc3NhZ2luZy1zdy5qcyIsInZhcGlkX3B1YmxpY19rZXkiOiJCSHdWaThLVHI3ZlNoX0lBWWN4YVpXVm00OVpPYUNPNVFlcjRxcnBXTW5CRzF6Q0V5YUhjYWtySTRjWE9KQTFWM2V1V2g0bXBIWTdjMkliR1k1cTh1OE0iLCJyZWZlcnJhbENvZGUiOiJFQllTTUIifQ=='));
                                        cfg.serviceWorker = window.location.origin + '/firebase-messaging-sw.js';
                                        cfg.site_url = window.location.origin + '/';
                                        cfg.domain = window.location.hostname;
                                        var promptCfg = JSON.parse(atob('eyJsb2dvIjpudWxsLCJoZWFkaW5nIjpudWxsLCJzdWJoZWFkaW5nIjpudWxsLCJ0aGVtZUNvbG9yIjoiIzAwMDAwMCIsImFsbG93VGV4dCI6bnVsbCwiZGVueVRleHQiOm51bGwsImRlc2t0b3AiOiJkaXNhYmxlIiwibW9iaWxlIjoiZGlzYWJsZSIsIm1vYmlsZUxvY2F0aW9uIjoiYm90dG9tIiwiZGVsYXkiOiIwIiwicmVhcHBlYXIiOiIwIiwiYm90dG9tQnV0dG9uIjoiZGlzYWJsZSIsImJ1dHRvblRvVW5zdWJzY3JpYmUiOiJkaXNhYmxlIiwibG9ja1BhZ2VDb250ZW50IjoiZGlzYWJsZSIsImJhY2tkcm9wIjoiZW5hYmxlIiwicG9wdXBfdHlwZSI6ImRlZmF1bHQtcHJvbXB0In0='));
                                        new LaraPush(cfg, promptCfg);
                                    }
                                }
                                LoadLaraPush();`
                            }}
                        />
                    </>
                )}
            </body>
        </html>
    )
}