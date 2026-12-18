import type { Metadata } from 'next'
import { connection } from 'next/server'
import { HighlightsGrid } from '@/components/sports/HighlightsGrid'
import { getHighlights } from '@/lib/api/highlights'

export const metadata: Metadata = {
    title: 'Sports Highlights & Videos',
    description: 'Watch race highlights, match recaps and tournament finals from official sports channels.',
    alternates: { canonical: '/highlights' },
}

export default async function HighlightsPage() {
    await connection()
    const videos = await getHighlights()
    return (
        <div className="min-h-screen">
            <section className="bg-slate-900 text-white">
                <div className="container-wide py-10 md:py-14">
                    <h1 className="text-4xl font-black tracking-tight md:text-6xl">Sports Highlights</h1>
                    <p className="mt-3 text-slate-300">Watch match recaps, race highlights and tournament finals.</p>
                </div>
            </section>
            <section aria-label="Videos" className="container-wide py-8 md:py-12">
                <HighlightsGrid videos={videos} />
            </section>
        </div>
    )
}
