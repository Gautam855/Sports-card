import { connection } from 'next/server'
import type { Metadata } from 'next'
import { getSectionArticle, getRelatedNews } from '@/lib/api/news'
import { SITE_URL, articlePath } from '@/lib/article-routing'
import { ViewTracker } from '@/components/analytics/ViewTracker'
import { ArticleCover } from '@/components/news/ArticleCover'
import { formatDate } from '@/lib/utils'
import { NewsCard } from '@/components/news/NewsCard'
import { BlogContent } from '@/components/blog/BlogContent'
import { DisplayAd, InArticleAd, MultiplexAd } from '@/components/ads/AdSenseSlot'
import Link from 'next/link'
import { articleAuthor, articleJsonLd, brandedTitle, breadcrumbJsonLd } from '@/lib/seo'

interface Props { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection()
  const article = await getSectionArticle((await params).slug, 'news')
  const title = brandedTitle(article.meta_title || article.title)
  const description = article.meta_description || article.excerpt || article.title
  const url = SITE_URL + articlePath(article)
  const image = article.cover_image || article.og_image
  return {
    title,
    description,
    authors: [{ name: articleAuthor(article).name, url: articleAuthor(article).url }],
    alternates: { canonical: url },
    openGraph: {
      title, description, url, type: 'article', publishedTime: article.published_at,
      modifiedTime: article.updated_at || article.published_at, authors: [articleAuthor(article).name], siteName: 'SportsLNV',
      images: image ? [{ url: image, alt: article.cover_alt || article.title }] : undefined,
    },
    twitter: { card: 'summary_large_image', title, description, images: image ? [image] : undefined },
  }
}

export default async function NewsDetailPage({ params }: Props) {
  await connection()
  const article = await getSectionArticle((await params).slug, 'news')

  const related = await getRelatedNews(article)
  const author = articleAuthor(article)
  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'News', path: '/news' },
    { name: article.title, path: articlePath(article) },
  ])

  return (
    <div className="container-wide py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd(article)).replace(/</g, '\\u003c') }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c') }} />
      <ViewTracker contentId={article.id} contentType="news" />
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold mb-4">{article.title}</h1>
        <div className="flex items-center gap-4 text-muted-foreground mb-8">
           <span>
             By{' '}
             {author.url ? <Link href={author.url} rel="author" className="hover:underline">{author.name}</Link> : author.name}
             {author.jobTitle && `, ${author.jobTitle}`}
           </span>
           <span>•</span>
           <time dateTime={article.published_at}>{formatDate(article.published_at)}</time>
           {article.updated_at && formatDate(article.updated_at) !== formatDate(article.published_at) && (
             <>
               <span>•</span>
               <span>Updated <time dateTime={article.updated_at}>{formatDate(article.updated_at)}</time></span>
             </>
           )}
        </div>

        <ArticleCover article={article} />

        {/* Display Ad — before content */}
        <DisplayAd className="mt-10" />

        <div className="mb-16">
          <BlogContent content={article.content || ''} />
        </div>

        {/* In-Article Ad — after content */}
        <InArticleAd />

        {/* Multiplex Ad — before related news */}
        <div className="flex justify-center">
          <MultiplexAd />
        </div>

        {related.length > 0 && (
          <div className="border-t border-border pt-10">
            <h2 className="text-2xl font-bold mb-6">Related News</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {related.map((item) => (
                <NewsCard key={item.id} article={item} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
