import { connection } from 'next/server'
import { getBreakingNews } from '@/lib/api/news'
import { articlePath } from '@/lib/article-routing'
import Link from 'next/link'

export async function BreakingNewsTicker() {
    await connection()
    let news: Awaited<ReturnType<typeof getBreakingNews>>

    try {
        news = await getBreakingNews(8)
    } catch {
        return null
    }

    if (!news.length) return null

    const items = [...news, ...news] // duplicate for seamless loop

    return (
        <div className="bg-red-600 text-white overflow-hidden h-9 flex items-center z-50">
            <div className="flex-shrink-0 bg-red-700 px-4 h-full flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                Breaking
            </div>
            <div className="relative flex-1 overflow-hidden">
                <div
                    className="flex gap-8 whitespace-nowrap animate-ticker"
                    style={{ animationDuration: `${Math.max(news.length * 4, 30)}s` }}
                >
                    {items.map((item, i) => {
                        const isDuplicate = i >= news.length
                        return (
                            <Link
                                key={`${item.id}-${i}`}
                                href={articlePath(item)}
                                className="text-xs hover:underline flex-shrink-0"
                                aria-hidden={isDuplicate ? 'true' : undefined}
                                tabIndex={isDuplicate ? -1 : undefined}
                            >
                                {item.title}
                                <span className="ml-8 text-red-300">•</span>
                            </Link>
                        )
                    })}
                </div>
            </div>
        </div>
    )
}
