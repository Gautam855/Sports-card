import 'server-only'
import { requestUser } from '@/lib/auth'
export async function verifyAdmin(req?: Request) {
    const user = await requestUser(req)
    if (!user) return { error: 'Unauthorized', status: 401 } as const
    if (!['admin', 'super_admin', 'editor'].includes(user.role)) return { error: 'Forbidden', status: 403 } as const
    return { userId: user.userId, role: user.role }
}
