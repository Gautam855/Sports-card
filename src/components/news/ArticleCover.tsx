import Image from 'next/image'
import type { News } from '@/lib/types'

export function ArticleCover({ article }: { article: News }) {
    if (!article.cover_image) return null

    return (
        <div className="relative aspect-video overflow-hidden rounded-2xl">
            <Image
                src={article.cover_image}
                alt={article.cover_alt || article.title}
                fill
                priority
                sizes="(max-width: 928px) calc(100vw - 32px), 896px"
                className="object-cover"
            />
        </div>
    )
}
