import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, symlink, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { sql, transaction, getPool } from '../src/lib/db'
import { database } from '../src/lib/db-query'
import { toggleLike } from '../src/lib/api/comments'
import { availableArticleImages } from '../src/lib/article-images'
import { storagePath, storageRoot } from '../src/lib/storage'
if (!process.env.DATABASE_URL || !new URL(process.env.DATABASE_URL).pathname.endsWith('_test')) throw new Error('Tests require a disposable database whose name ends in _test')
after(async () => { await getPool().end() })
test('SQL composition, transactions, concurrent counters and storage isolation', async () => {
    const userId = randomUUID(), articleId = randomUUID(), categoryId = randomUUID()
    try {
        await sql("INSERT INTO profiles(id,email,username,password_hash) VALUES ($1,$2,$3,'private-hash')", [userId, `${userId}@test.invalid`, userId])
        await sql("INSERT INTO news_categories(id,name,slug) VALUES ($1,'Test',$2)", [categoryId, categoryId])
        const inserted = await database.table('news').insert({ id: articleId, title: "Sport's story", slug: articleId, content: '<p>Test</p>', author_id: userId, category_id: categoryId, status: 'published' }).select(`
            id,title,author:profiles(id,username),category:news_categories(id,name)
        `).single()
        assert.equal(inserted.error, null)
        assert.equal(inserted.data?.author.id, userId)
        assert.equal(inserted.data?.author.password_hash, undefined)
        assert.equal(inserted.data?.category.id, categoryId)
        const attack = await database.table('news').select('id').eq('slug', "' OR 1=1 --")
        assert.equal(attack.error, null); assert.deepEqual(attack.data, [])
        const badSort = database.table('news')
        assert.throws(() => badSort.order('created_at; DROP TABLE profiles'))
        const counted = await database.table('news').select('id', { count: 'exact' }).eq('id', articleId).range(10, 15)
        assert.equal(counted.count, 1); assert.deepEqual(counted.data, [])
        const filtered = await database.table('news').select('id').whereAny([['title', 'ILIKE', '%story%'], ['slug', '=', 'absent']]).eq('id', articleId)
        assert.equal(filtered.data?.length, 1)
        const updated = await database.table('news').update({ excerpt: 'Updated' }).eq('id', articleId).select('id,excerpt,author:profiles(id)').single()
        assert.equal(updated.error, null); assert.equal(updated.data?.excerpt, 'Updated')
        const unscoped = await database.table('news').delete()
        assert.ok(unscoped.error)
        const rollbackSlug = randomUUID()
        await assert.rejects(transaction(async client => {
            await client.query('INSERT INTO news_categories(name,slug) VALUES ($1,$2)', ['Rollback', rollbackSlug])
            throw new Error('Roll back this transaction')
        }))
        assert.equal((await sql('SELECT id FROM news_categories WHERE slug=$1', [rollbackSlug])).rowCount, 0)
        const toggles = await Promise.all(Array.from({ length: 12 }, () => toggleLike(articleId, userId)))
        assert.equal(toggles.filter(r => r.liked).length, 6)
        const state = await sql('SELECT likes, (SELECT count(*)::integer FROM reactions WHERE content_id=$1) AS count FROM news WHERE id=$1', [articleId])
        assert.deepEqual(state.rows[0], { likes: 0, count: 0 })
        await Promise.all(Array.from({ length: 20 }, () => sql('UPDATE news SET views=COALESCE(views,0)+1 WHERE id=$1', [articleId])))
        assert.equal((await sql('SELECT views FROM news WHERE id=$1', [articleId])).rows[0].views, 20)
        const folder = `test-${randomUUID()}`
        const filename = await storagePath('media', [folder, 'image.webp'], true)
        await writeFile(filename, 'test')
        assert.ok(filename.startsWith(path.join(storageRoot, 'media')))
        const original = { id: articleId, title: 'Readable without images', slug: articleId, published_at: new Date().toISOString(), cover_image: `/uploads/${folder}/missing.webp` }
        const withoutImage = await availableArticleImages(original)
        assert.equal(withoutImage.cover_image, undefined)
        assert.equal(withoutImage.title, original.title)
        assert.equal(original.cover_image, `/uploads/${folder}/missing.webp`)
        assert.equal((await availableArticleImages({ ...original, cover_image: `/uploads/${folder}/image.webp` })).cover_image, `/uploads/${folder}/image.webp`)
        assert.equal((await availableArticleImages({ ...original, cover_image: 'https://example.com/sports.jpg' })).cover_image, 'https://example.com/sports.jpg')
        await assert.rejects(storagePath('media', ['..', 'secret']))
        await assert.rejects(storagePath('media', ['folder/../../secret']))
        const outside = await mkdtemp(path.join(os.tmpdir(), 'sports-outside-'))
        try {
            await symlink(outside, path.join(storageRoot, 'media', folder, 'escape'))
            await assert.rejects(storagePath('media', [folder, 'escape', 'secret']))
        } finally { await rm(outside, { recursive: true, force: true }); await rm(path.join(storageRoot, 'media', folder), { recursive: true, force: true }) }
    } finally {
        await sql('DELETE FROM reactions WHERE content_id=$1', [articleId])
        await sql('DELETE FROM news WHERE id=$1', [articleId])
        await sql('DELETE FROM news_categories WHERE id=$1', [categoryId])
        await sql('DELETE FROM profiles WHERE id=$1', [userId])
    }
})
