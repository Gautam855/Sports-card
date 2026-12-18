'use client'
export async function api<T = any>(url: string, options?: RequestInit): Promise<T> {
    const response = await fetch(url, { ...options, headers: { ...(options?.body ? { 'Content-Type': 'application/json' } : {}), ...options?.headers } })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error || 'Request failed')
    return body
}
