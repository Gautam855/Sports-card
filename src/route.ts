import { NextResponse } from 'next/server'

// Password login is handled by /api/auth/signin. Old OAuth links must sign in again.
export async function GET(request: Request) {
    return NextResponse.redirect(new URL('/login', request.url))
}
