import { NextResponse } from 'next/server'
export async function POST(request: Request) {
    const origin = request.headers.get('origin')
    if (origin && new URL(origin).host !== (request.headers.get('host') || new URL(request.url).host)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    const response = NextResponse.json({ success: true })
    response.cookies.set('sp_auth_token', '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 })
    return response
}
