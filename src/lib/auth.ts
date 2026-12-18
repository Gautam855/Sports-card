import 'server-only'
import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { sql } from './db'

function secret() {
    const value = process.env.JWT_SECRET
    if (!value || value.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters')
    return new TextEncoder().encode(value)
}
export interface JWTPayload { userId: string; email: string; username: string; role: string }
export async function createToken(payload: JWTPayload): Promise<string> {
    return new SignJWT({ ...payload }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('7d').sign(secret())
}
export async function verifyToken(token: string): Promise<JWTPayload | null> {
    try {
        const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] })
        return typeof payload.userId === 'string' ? payload as unknown as JWTPayload : null
    } catch { return null }
}
export function sessionResponse(body: unknown, token: string) {
    const response = NextResponse.json(body)
    response.cookies.set('sp_auth_token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 7 * 86400 })
    return response
}
export async function requestUser(request?: Request): Promise<JWTPayload | null> {
    const header = request?.headers.get('authorization')
    const bearer = header?.startsWith('Bearer ') ? header.slice(7) : null
    const token = bearer && bearer !== 'null' && bearer !== 'undefined' ? bearer : (await cookies()).get('sp_auth_token')?.value
    if (!token) return null
    if (request && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
        const origin = request.headers.get('origin')
        const host = request.headers.get('host') || new URL(request.url).host
        if (origin && new URL(origin).host !== host) return null
    }
    const decoded = await verifyToken(token)
    if (!decoded) return null
    // Honor role changes and account deletion immediately.
    const { rows } = await sql('SELECT id, email, username, role FROM profiles WHERE id = $1 AND COALESCE(is_banned, false) = false', [decoded.userId])
    return rows[0] ? { userId: rows[0].id, email: rows[0].email, username: rows[0].username, role: rows[0].role } : null
}
