'use client'

import { useState } from 'react'
import { ExternalLink, Play } from 'lucide-react'
import type { Highlight } from '@/lib/api/highlights'

export function HighlightsGrid({ videos }: { videos: Highlight[] }) {
    const [playing, setPlaying] = useState<string | null>(null)
    return (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {videos.map((video, index) => {
                const watch = `https://www.youtube.com/watch?v=${video.id}`
                return (
                    <article key={video.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        <div className="relative aspect-video bg-slate-900">
                            {playing === video.id ? (
                                <iframe title={video.title} className="absolute inset-0 h-full w-full"
                                    src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1`}
                                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
                                    referrerPolicy="strict-origin-when-cross-origin" />
                            ) : (
                                <a href={watch} aria-label={`Play ${video.title}`} className="group block h-full w-full"
                                    onClick={event => {
                                        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
                                        event.preventDefault()
                                        setPlaying(video.id)
                                    }}>
                                    <img src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`} alt="" width={480} height={360}
                                        loading={index === 0 ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover" />
                                    <span className="absolute inset-0 grid place-items-center bg-black/15 group-hover:bg-black/25">
                                        <Play aria-hidden="true" className="h-12 w-12 rounded-full bg-red-600 p-3 text-white" />
                                    </span>
                                </a>
                            )}
                        </div>
                        <div className="space-y-2 p-4">
                            <p className="text-xs text-slate-600">{video.publisher} · <time dateTime={video.publishedAt}>{new Date(video.publishedAt).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' })}</time></p>
                            <h2 className="font-bold leading-snug text-slate-900">{video.title}</h2>
                            <a href={watch} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-bold text-red-700 hover:underline">
                                Watch on YouTube <ExternalLink aria-hidden="true" className="h-3 w-3" />
                            </a>
                        </div>
                    </article>
                )
            })}
        </div>
    )
}
