'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { isAdFreePath } from './AdSenseScript'

interface AdProps {
    className?: string
}

/** Pushes adsbygoogle on mount only when the slot has non-zero width */
function useAdPush(ref: React.RefObject<HTMLModElement | null>) {
    const queued = useRef<HTMLModElement | null>(null)
    useEffect(() => {
        const el = ref.current
        if (!el) return

        const pushAd = () => {
            try {
                if (el === queued.current || el.hasAttribute('data-adsbygoogle-status')) return true
                if (el.offsetWidth > 0) {
                    ;(window as any).adsbygoogle = (window as any).adsbygoogle || []
                    ;(window as any).adsbygoogle.push({})
                    queued.current = el
                    return true
                }
            } catch {
                // Ignore AdSense errors silently without polluting console
            }
            return false
        }

        if (pushAd()) return

        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    if (entry.contentRect.width > 0) {
                        if (pushAd()) {
                            ro.disconnect()
                        }
                    }
                }
            })
            ro.observe(el)
            return () => ro.disconnect()
        }
    }, [ref])
}

function HeaderUnit() {
    const ref = useRef<HTMLModElement>(null)
    useAdPush(ref)
    return (
        <aside aria-label="Advertisements" data-header-ad className="mx-auto w-full max-w-screen-xl px-4 py-5 text-center">
            <p className="mb-2 text-[10px] uppercase tracking-widest text-slate-500">Advertisements</p>
            <ins ref={ref} className="adsbygoogle block h-[50px] w-full sm:h-[90px]"
                data-ad-client="ca-pub-4573815949018090" data-ad-slot="8726422424" />
        </aside>
    )
}

export function HeaderAd() {
    const path = usePathname()
    if (isAdFreePath(path)) return null
    return <HeaderUnit key={path} />
}

/** Display Ad — auto-format, full-width responsive */
export function DisplayAd({ className }: AdProps) {
    const ref = useRef<HTMLModElement>(null)
    useAdPush(ref)

    return (
        <div className={`my-6 w-full min-h-[100px] overflow-hidden ${className || ''}`}>
            <ins
                ref={ref}
                className="adsbygoogle"
                style={{ display: 'block' }}
                data-ad-client="ca-pub-4573815949018090"
                data-ad-slot="8726422424"
                data-ad-format="auto"
                data-full-width-responsive="true"
            />
        </div>
    )
}

/** In-Article Ad — fluid format, centered */
export function InArticleAd({ className }: AdProps) {
    const ref = useRef<HTMLModElement>(null)
    useAdPush(ref)

    return (
        <div className={`my-8 w-full min-h-[100px] overflow-hidden ${className || ''}`}>
            <ins
                ref={ref}
                className="adsbygoogle"
                style={{ display: 'block', textAlign: 'center' }}
                data-ad-layout="in-article"
                data-ad-format="fluid"
                data-ad-client="ca-pub-4573815949018090"
                data-ad-slot="5629485791"
            />
        </div>
    )
}

/** In-Feed Ad — fluid format for between list items */
export function InFeedAd({ className }: AdProps) {
    const ref = useRef<HTMLModElement>(null)
    useAdPush(ref)

    return (
        <div className={`my-4 w-full min-h-[100px] overflow-hidden ${className || ''}`}>
            <ins
                ref={ref}
                className="adsbygoogle"
                style={{ display: 'block' }}
                data-ad-format="fluid"
                data-ad-layout-key="-gx+a+3n-h4+ib"
                data-ad-client="ca-pub-4573815949018090"
                data-ad-slot="4248586675"
            />
        </div>
    )
}

/** Multiplex Ad — grid of recommended content style ads */
export function MultiplexAd({ className }: AdProps) {
    const ref = useRef<HTMLModElement>(null)
    useAdPush(ref)

    return (
        <div className={`my-8 w-full min-h-[200px] overflow-hidden ${className || ''}`}>
            <ins
                ref={ref}
                className="adsbygoogle"
                style={{ display: 'inline-block', width: '100%', maxWidth: '600px', height: '200px' }}
                data-ad-client="ca-pub-4573815949018090"
                data-ad-slot="9028062330"
            />
        </div>
    )
}
