import 'server-only'
import { unstable_cache } from 'next/cache'
import { XMLParser } from 'fast-xml-parser'

export interface Highlight {
    id: string
    title: string
    publisher: string
    publishedAt: string
}

const nba = 'UCWJ2lWNubArHWmf3FIHbfcQ'
const formulaOne = 'UCB_qr75-ydFVKSF9Dmo6izg'

// Verified publisher uploads remain available while a feed is offline.
const featured: Highlight[] = [
    { id: 'gYVEQWkpIMA', title: 'Race Highlights | 2026 Abu Dhabi Grand Prix', publisher: 'FORMULA 1', publishedAt: '2026-12-06' },
    { id: 'Ygn13xWQnp0', title: 'Grizzlies at Trail Blazers | NBA Cup Highlights', publisher: 'NBA', publishedAt: '2026-12-06' },
    { id: 'bKF9rN81zmY', title: 'Carlos Alcaraz vs Novak Djokovic | Wimbledon 2024 Final Highlights', publisher: 'Wimbledon', publishedAt: '2024-07-14' },
    { id: 'IipmpVcISXE', title: 'Argentina v France | 2022 FIFA World Cup Final Highlights', publisher: 'FIFA', publishedAt: '2023-12-18' },
]

interface FeedEntry {
    'yt:videoId'?: string
    title?: string
    published?: string
    author?: { name?: string }
}

const parser = new XMLParser({ parseTagValue: false, isArray: (_, path) => path === 'feed.entry' })
async function readChannel(id: string, highlightsOnly: boolean): Promise<Highlight[]> {
    const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, {
        cache: 'no-store', signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw new Error(`Video feed HTTP ${response.status}`)
    const entries: FeedEntry[] = parser.parse(await response.text()).feed?.entry ?? []
    const videos: Highlight[] = []
    for (const entry of entries) {
        const videoId = entry['yt:videoId']
        if (!videoId || !/^[\w-]{11}$/.test(videoId) || !entry.title || !entry.author?.name || !entry.published || !Number.isFinite(Date.parse(entry.published))) continue
        if (highlightsOnly && !/highlight/i.test(entry.title)) continue
        videos.push({ id: videoId, title: entry.title, publisher: entry.author.name, publishedAt: entry.published })
    }
    return videos
}

// Cache successful responses per channel, so one publisher outage cannot erase the other feed.
const cachedChannel = unstable_cache(readChannel, ['highlights-atom-v1'], { revalidate: 3600, tags: ['highlights'] })

// Older deployments configured the branded channel by handle with a Data API key.
const resolveBrandedChannel = unstable_cache(async (): Promise<string | undefined> => {
    const key = process.env.YOUTUBE_API_KEY
    if (!key) return undefined
    const response = await fetch('https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=sportslnvhub', {
        headers: { 'X-Goog-Api-Key': key }, cache: 'no-store', signal: AbortSignal.timeout(2500),
    })
    if (!response.ok) throw new Error(`Channel lookup HTTP ${response.status}`)
    return (await response.json()).items?.[0]?.id
}, ['sportslnv-youtube-handle'], { revalidate: 86400 })

export async function getHighlights(): Promise<Highlight[]> {
    const channel = process.env.YOUTUBE_CHANNEL_ID || (process.env.YOUTUBE_API_KEY && await resolveBrandedChannel().catch(() => undefined))
    if (channel && /^UC[\w-]{22}$/.test(channel)) {
        const ownVideos = await cachedChannel(channel, false).catch(() => [])
        if (ownVideos.length) return ownVideos
    }
    const feeds = await Promise.all([nba, formulaOne].map(id => cachedChannel(id, true).catch(() => [])))
    const latest = feeds.flat().sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    const videos = new Map<string, Highlight>()
    for (const item of [...latest, ...featured]) {
        if (!videos.has(item.id)) videos.set(item.id, item)
    }
    return Array.from(videos.values())
}
