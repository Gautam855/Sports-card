'use client'
import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'
interface User { id: string; email: string; username: string; display_name?: string; avatar_url?: string; role: string }
interface AuthContextType {
    user: User | null; loading: boolean; isAdmin: boolean
    login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
    signup: (email: string, password: string, username: string) => Promise<{ success: boolean; error?: string }>
    logout: () => Promise<void>; getToken: () => string | null
}
const AuthContext = createContext<AuthContextType | null>(null)
export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [loading, setLoading] = useState(true)
    useEffect(() => {
        localStorage.removeItem('sp_auth_token')
        localStorage.removeItem('sp_auth_user')
        const controller = new AbortController()
        fetch('/api/auth/me', { cache: 'no-store', signal: controller.signal })
            .then(res => res.json()).then(data => setUser(data.user || null))
            .catch(() => {}).finally(() => setLoading(false))
        return () => controller.abort()
    }, [])
    const authenticate = useCallback(async (path: string, body: object) => {
        try {
            const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            const data = await response.json()
            if (!response.ok) return { success: false, error: data.error || 'Authentication failed' }
            setUser(data.user)
            return { success: true }
        } catch { return { success: false, error: 'Network error. Please try again.' } }
    }, [])
    const login = useCallback((email: string, password: string) => authenticate('/api/auth/signin', { email, password }), [authenticate])
    const signup = useCallback((email: string, password: string, username: string) => authenticate('/api/auth/signup', { email, password, username }), [authenticate])
    const logout = useCallback(async () => {
        const response = await fetch('/api/auth/signout', { method: 'POST' })
        if (response.ok) setUser(null)
    }, [])
    const getToken = useCallback(() => null, []) // Same-origin requests use the HTTP-only session cookie.
    const isAdmin = !!user && ['admin', 'super_admin', 'editor'].includes(user.role)
    return <AuthContext.Provider value={{ user, loading, isAdmin, login, signup, logout, getToken }}>{children}</AuthContext.Provider>
}
export function useAuth() {
    const context = useContext(AuthContext)
    if (!context) throw new Error('useAuth must be used within an AuthProvider')
    return context
}
