import { verifyAdmin } from '@/lib/api/admin-auth'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { database } from '@/lib/db-query'
import { getDashboardCharts } from '@/lib/api/admin-stats'
import { AdminStatsCards } from '@/components/admin/AdminStatsCards'
import { AdminRecentActivity } from '@/components/admin/AdminRecentActivity'
import { AdminCharts } from '@/components/admin/AdminCharts'

export const metadata: Metadata = { title: 'Dashboard' }

export default async function AdminDashboard() {
    const auth = await verifyAdmin()
    if ('error' in auth) redirect('/login?redirect=/admin/dashboard')

    const [
        { count: totalNews },
        { count: totalUsers },
        { count: totalComments },
        { data: recentNews },
        { data: topNews },
        charts,
    ] = await Promise.all([
        database.table('news').select('*', { count: 'exact', head: true }),
        database.table('profiles').select('*', { count: 'exact', head: true }),
        database.table('comments').select('*', { count: 'exact', head: true }),
        database.table('news').select('id,title,slug,is_news,views,published_at,status').order('created_at', { ascending: false }).limit(5),
        database.table('news').select('id,title,slug,is_news,views').eq('status', 'published').order('views', { ascending: false }).limit(5),
        getDashboardCharts(),
    ])

    const stats = {
        totalNews: totalNews ?? 0,
        totalUsers: totalUsers ?? 0,
        totalComments: totalComments ?? 0,
    }

    return (
        <div className="space-y-8">
            <div>
                <h1 className="font-display text-2xl md:text-3xl font-bold">Dashboard</h1>
                <p className="text-muted-foreground mt-1">Welcome back! Here&apos;s what&apos;s happening.</p>
            </div>

            <AdminStatsCards stats={stats} />
            <AdminCharts {...charts} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <AdminRecentActivity title="Recently Added" items={(recentNews ?? []).map(row => ({ ...row, id: row.id, title: row.title, slug: row.slug, is_news: row.is_news }))} showViews />
                <AdminRecentActivity title="Most Viewed" items={(topNews ?? []).map(row => ({ ...row, id: row.id, title: row.title, slug: row.slug, is_news: row.is_news }))} showViews />
            </div>
        </div>
    )
}
