import { NextRequest, NextResponse } from 'next/server'
import { database } from '@/lib/db-query'
import { verifyAdmin } from '@/lib/api/admin-auth'

/**
 * GET /api/admin/users — Fetch all users
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await verifyAdmin(req)
        if ('error' in auth) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }



        // Fetch users from profiles table
        const { data, error } = await database
            .table('profiles')
            .select('id, email, username, display_name, avatar_url, role, bio, created_at, updated_at')
            .order('created_at', { ascending: false })

        if (error) throw error

        return NextResponse.json({ users: data })
    } catch (err: any) {
        return NextResponse.json(
            { error: err?.message ?? 'Failed to fetch users' },
            { status: 500 }
        )
    }
}

/**
 * PATCH /api/admin/users — Update user role or data
 */
export async function PATCH(req: NextRequest) {
    try {
        const auth = await verifyAdmin(req)
        if ('error' in auth) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }



        if (!['admin', 'super_admin'].includes(auth.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        const body = await req.json()
        const { id, role, display_name } = body

        if (!id) {
            return NextResponse.json({ error: 'Missing user ID' }, { status: 400 })
        }

        const updates: any = {}
        if (role && !['user', 'editor', 'admin', 'super_admin'].includes(role)) return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
        if (role === 'super_admin' && auth.role !== 'super_admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        if (role) updates.role = role
        if (display_name) updates.display_name = display_name

        const { data, error } = await database
            .table('profiles')
            .update(updates)
            .eq('id', id)
            .select('id, email, username, display_name, avatar_url, role, bio, created_at, updated_at')
            .single()

        if (error) throw error

        return NextResponse.json({ user: data })
    } catch (err: any) {
        return NextResponse.json(
            { error: err?.message ?? 'Failed to update user' },
            { status: 500 }
        )
    }
}

/**
 * DELETE /api/admin/users — Delete a user profile
 */
export async function DELETE(req: NextRequest) {
    try {
        const auth = await verifyAdmin(req)
        if ('error' in auth) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }



        if (!['admin', 'super_admin'].includes(auth.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        const { searchParams } = new URL(req.url)
        const id = searchParams.get('id')

        if (!id) {
            return NextResponse.json({ error: 'Missing user ID' }, { status: 400 })
        }

        const { error } = await database
            .table('profiles')
            .delete()
            .eq('id', id)

        if (error) throw error

        return NextResponse.json({ success: true })
    } catch (err: any) {
        return NextResponse.json(
            { error: err?.message ?? 'Failed to delete user' },
            { status: 500 }
        )
    }
}
