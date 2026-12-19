'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'

/** Pages where ads must never load. Staff clicks there count as invalid traffic. */
export const isAdFreePath = (path: string) => /^\/(?:admin|api|auth|login|register)(?:\/|$)/.test(path)

export function AdSenseScript() {
    if (isAdFreePath(usePathname())) return null
    return (
        <Script
            id="adsbygoogle-sdk"
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4573815949018090"
            crossOrigin="anonymous"
            strategy="lazyOnload"
            data-page-level-ads="false"
        />
    )
}
