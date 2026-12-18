'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/client-api'
import { BlogEditorClient } from '@/components/admin/BlogEditorClient'
import { Loader2 } from 'lucide-react'

export default function NewBlogPage() {
    const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        api('/api/categories').then(data => setCategories(data.categories))
            .catch(() => {}).finally(() => setLoading(false))
    }, [])

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <BlogEditorClient categories={categories} />
        </div>
    )
}
