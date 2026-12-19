import 'server-only'
import { sql } from '@/lib/db'

/** One row per day for the last 30 days (IST), including days with no views. */
export const DAILY_VIEWS_SQL = `
    WITH days AS (
        SELECT generate_series((now() AT TIME ZONE 'Asia/Kolkata')::date - 29, (now() AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day')::date AS day
    ), events AS (
        SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day, ip_hash
        FROM analytics_events
        WHERE event_type = 'view' AND created_at > now() - interval '31 days'
    )
    SELECT to_char(days.day, 'YYYY-MM-DD') AS day, count(events.day)::int AS views, count(DISTINCT events.ip_hash)::int AS visitors
    FROM days LEFT JOIN events USING (day)
    GROUP BY days.day ORDER BY days.day`

export const SPORT_TOTALS_SQL = `
    SELECT c.name, count(*)::int AS articles, COALESCE(sum(n.views), 0)::int AS views
    FROM news n JOIN news_categories c ON c.id = n.category_id
    WHERE n.status = 'published'
    GROUP BY c.name ORDER BY articles DESC, c.name LIMIT 8`

export async function getDashboardCharts() {
    const [daily, sports] = await Promise.all([
        sql<{ day: string; views: number; visitors: number }>(DAILY_VIEWS_SQL),
        sql<{ name: string; articles: number; views: number }>(SPORT_TOTALS_SQL),
    ])
    return { daily: daily.rows, sports: sports.rows }
}
