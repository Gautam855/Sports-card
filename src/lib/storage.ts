import 'server-only'
import path from 'node:path'
import { mkdir, realpath, lstat } from 'node:fs/promises'
export const storageRoot = path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_ROOT || path.join(process.cwd(), 'storage'))
export async function storagePath(bucket: 'media' | 'site-files', parts: string[], createParent = false): Promise<string> {
    if (!parts.length || parts.some(p => !p || p === '.' || p === '..' || /[\\/\x00-\x1f]/.test(p) || p.startsWith('.'))) throw new Error('Invalid storage path')
    const root = path.join(/*turbopackIgnore: true*/ storageRoot, bucket)
    const file = path.join(/*turbopackIgnore: true*/ root, ...parts)
    if (!file.startsWith(root + path.sep)) throw new Error('Invalid storage path')
    if (createParent) await mkdir(path.dirname(file), { recursive: true })
    // Reject symlink escapes for migrated files as well as newly uploaded paths.
    const resolvedRoot = await realpath(/*turbopackIgnore: true*/ root)
    const parent = await realpath(/*turbopackIgnore: true*/ path.dirname(file))
    if (parent !== resolvedRoot && !parent.startsWith(resolvedRoot + path.sep)) throw new Error('Invalid storage path')
    try { if ((await lstat(/*turbopackIgnore: true*/ file)).isSymbolicLink()) throw new Error('Invalid storage path') }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    return file
}
export const contentTypes: Record<string, string> = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.avif': 'image/avif', '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.json': 'application/json' }
