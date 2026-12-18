import { NextResponse } from 'next/server'
import { database } from '@/lib/db-query'
import { requestUser } from '@/lib/auth'

export async function GET(request: Request) {
  try {
    const decoded = await requestUser(request)
    if (!decoded) return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 })

    // Fetch fresh user data from database

    const { data: user, error } = await database
      .table('profiles')
      .select('id, email, username, display_name, role, avatar_url')
      .eq('id', decoded.userId)
      .single()

    if (error || !user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ user })
  } catch (err: any) {
    console.error('Auth me error:', err)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
