import { Fragment } from 'react'
import { SITE_URL } from '@/lib/article-routing'
import { connection } from 'next/server'
import { getNews } from '@/lib/api/news'
import { Pagination } from '@/components/ui/Pagination'
import { NewsCard } from '@/components/news/NewsCard'
import { InFeedAd, DisplayAd } from '@/components/ads/AdSenseSlot'

export const metadata = {
  title: 'Latest Sports News',
  alternates: { canonical: SITE_URL + '/news' },
  openGraph: { title: 'Latest Sports News', url: SITE_URL + '/news' },
}

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await connection()
  const { page } = await searchParams
  const currentPage = Math.max(1, parseInt(page || '1', 10) || 1)
  const { data: articles, count, limit, total_pages } = await getNews({ section: 'news' }, { page: currentPage })

  return (
    <div className="container-wide py-10">
      <h1 className="text-3xl font-bold mb-8">Latest Sports News</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {articles.length > 0 ? (
          articles.map((article, index) => (
            <Fragment key={article.id}>
              <NewsCard article={article} />
              {/* In-Feed Ad after every 6th card */}
              {(index + 1) % 6 === 0 && index < articles.length - 1 && (
                <div key={`ad-${index}`} className="col-span-1 md:col-span-2 lg:col-span-3">
                  <InFeedAd />
                </div>
              )}
            </Fragment>
          ))
        ) : (
          <div className="col-span-full py-20 text-center">
            <p className="text-muted-foreground">No news articles found at the moment.</p>
          </div>
        )}
      </div>

      {articles.length > 0 && (
        <>
          <DisplayAd className="mt-8" />
          <Pagination baseUrl="/news" currentPage={currentPage} totalPages={total_pages} totalCount={count} limit={limit} className="mt-8" />
        </>
      )}
    </div>
  )
}

