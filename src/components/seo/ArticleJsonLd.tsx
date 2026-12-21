import type { News } from '@/lib/types'
import { articleSchema } from '@/lib/article-schema'

export function ArticleJsonLd({ article }: { article: News }) {
    return articleSchema(article).map(schema => (
        <script
            key={schema['@type']}
            type="application/ld+json"
            // Escape "<" so article text can never close the script tag.
            dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }}
        />
    ))
}
