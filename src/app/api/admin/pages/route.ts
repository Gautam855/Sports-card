import { revalidateTag } from 'next/cache'
import { NextRequest, NextResponse } from 'next/server'
import { database } from '@/lib/db-query'
import { verifyAdmin } from '@/lib/api/admin-auth'

// GET /api/admin/pages — List custom pages with pagination, search & filters
export async function GET(req: NextRequest) {
    try {
        const auth = await verifyAdmin(req)
        if ('error' in auth) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }


        const { searchParams } = new URL(req.url)

        const all = searchParams.get('all') === 'true'
        const hasPaginationParams = searchParams.has('page') || searchParams.has('limit') || searchParams.has('search') || searchParams.has('status')

        // 1. Always fetch overall statistics across all pages in the table
        const [totalRes, publishedRes, draftRes] = await Promise.all([
            database.table('custom_pages').select('*', { count: 'exact', head: true }),
            database.table('custom_pages').select('*', { count: 'exact', head: true }).eq('status', 'published'),
            database.table('custom_pages').select('*', { count: 'exact', head: true }).eq('status', 'draft'),
        ])

        const stats = {
            total: totalRes.count ?? 0,
            published: publishedRes.count ?? 0,
            draft: draftRes.count ?? 0,
        }

        // 2. If 'all=true' or called without any params (backward-compat for dropdowns)
        if (all || !hasPaginationParams) {
            const allPages: any[] = []
            let from = 0
            const CHUNK_SIZE = 1000
            while (true) {
                const { data, error } = await database
                    .table('custom_pages')
                    .select('id, title, slug, status, meta_title, meta_description, page_title, banner_image, created_by, created_at, updated_at')
                    .order('created_at', { ascending: false })
                    .range(from, from + CHUNK_SIZE - 1)

                if (error) throw error
                if (!data || data.length === 0) break
                allPages.push(...data)
                if (data.length < CHUNK_SIZE) break
                from += CHUNK_SIZE
            }

            return NextResponse.json({
                pages: allPages,
                stats,
            })
        }

        // 3. Paginated query with search and status filters
        const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
        const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '25', 10)))
        const search = searchParams.get('search')?.trim() || ''
        const status = searchParams.get('status')?.trim() || 'all'

        let query = database
            .table('custom_pages')
            .select('id, title, slug, status, meta_title, meta_description, page_title, banner_image, created_by, created_at, updated_at', { count: 'exact' })

        if (status === 'published' || status === 'draft') {
            query = query.eq('status', status)
        }

        if (search) {
            // Strip characters that break search wildcard syntax: %, _, ,, (, ), "
            const cleanSearch = search.replace(/[%_,()"]/g, ' ').trim()
            if (cleanSearch) {
                const pattern = `%${cleanSearch}%`
                query = query.whereAny([['title', 'ILIKE', pattern], ['slug', 'ILIKE', pattern]])
            }
        }

        const offset = (page - 1) * limit
        const { data: pages, count: filteredCount, error } = await query
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1)

        if (error) throw error

        const totalFiltered = filteredCount ?? 0
        const totalPages = Math.ceil(totalFiltered / limit)

        return NextResponse.json({
            pages: pages ?? [],
            pagination: {
                page,
                limit,
                total: totalFiltered,
                totalPages,
            },
            stats,
        })
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to fetch pages'
        return NextResponse.json({ error: message }, { status: 500 })
    }
}

// POST /api/admin/pages — Create a new custom page
export async function POST(req: NextRequest) {
    try {
        const auth = await verifyAdmin(req)
        if ('error' in auth) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }

        const body = await req.json()
        const { title, slug, html_content, meta_title, meta_description, status, page_title, banner_image } = body

        if (!title || !slug) {
            return NextResponse.json({ error: 'Title and slug are required' }, { status: 400 })
        }

        // Validate slug format
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            return NextResponse.json(
                { error: 'Slug must be lowercase letters, numbers, and hyphens only' },
                { status: 400 }
            )
        }



        // Check for duplicate slug
        const { data: existing } = await database
            .table('custom_pages')
            .select('id')
            .eq('slug', slug)
            .maybeSingle()

        if (existing) {
            return NextResponse.json({ error: 'A page with this slug already exists' }, { status: 409 })
        }

        const { data, error } = await database
            .table('custom_pages')
            .insert({
                title,
                slug,
                html_content: html_content || '',
                meta_title: meta_title || null,
                meta_description: meta_description || null,
                page_title: page_title || null,
                banner_image: banner_image || null,
                status: status || 'draft',
                created_by: auth.userId,
            })
            .select()
            .single()

        if (error) throw error

        revalidateTag('pages', { expire: 0 })
        return NextResponse.json({ page: data }, { status: 201 })
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to create page'
        return NextResponse.json({ error: message }, { status: 500 })
    }
}
