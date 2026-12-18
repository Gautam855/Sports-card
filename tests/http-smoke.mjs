// Defaults to a disposable *_test database. A pre-cutover Docker preview can
// explicitly opt in; every write uses a new fixture ID and is cleaned up.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'
import sharp from 'sharp'
const connectionString = process.env.DATABASE_URL
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'
const privatePreview = process.env.ALLOW_DEPLOYMENT_SMOKE === '1' && ['127.0.0.1', 'localhost', 'nginx'].includes(new URL(base).hostname)
if (!connectionString || (!new URL(connectionString).pathname.endsWith('_test') && !privatePreview)) throw new Error('Use a disposable *_test database, or explicitly opt into the private pre-cutover preview')
const db = new pg.Client({ connectionString })
const suffix = randomUUID(), username = 'test-' + suffix, email = username + '@test.invalid', password = randomUUID()
let cookie = '', userId, articleId, categoryId, pageId, merchandiseId, playerId, scriptId, mediaPath
const filename = 'google' + suffix.replaceAll('-', '') + '.html'
async function request(url, { method = 'GET', body, headers = {}, status = 200, anonymous = false } = {}) {
    const response = await fetch(base + url, { method, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body), headers: { ...(!anonymous && cookie ? { Cookie: cookie } : {}), ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...headers }, redirect: 'manual' })
    const text = await response.text()
    assert.equal(response.status, status, `${method} ${url}: ${response.status} ${text.slice(0, 300)}`)
    return { response, body: response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text }
}
await db.connect()
try {
    await request('/api/health')
    await request('/api/admin/blogs', { anonymous: true, status: 401 })
    const signup = await request('/api/auth/signup', { method: 'POST', body: { email, password, username } })
    userId = signup.body.user.id
    const setCookie = signup.response.headers.get('set-cookie')
    assert.match(setCookie, /HttpOnly/i); assert.match(setCookie, /SameSite=lax/i); assert.match(setCookie, /Secure/i)
    cookie = setCookie.split(';')[0]
    await request('/api/admin/blogs', { status: 403 })
    await request('/api/upload', { method: 'POST', status: 403 })
    await db.query("UPDATE profiles SET role='admin' WHERE id=$1", [userId])
    await request('/api/auth/signin', { method: 'POST', body: { email, password: 'wrong-password' }, status: 401 })
    const login = await request('/api/auth/signin', { method: 'POST', body: { email, password } })
    cookie = login.response.headers.get('set-cookie').split(';')[0]
    await request('/api/auth/me')
    await db.query('UPDATE profiles SET is_banned=true WHERE id=$1', [userId])
    await request('/api/auth/me', { status: 401 })
    await request('/api/auth/signin', { method: 'POST', body: { email, password }, status: 401 })
    await db.query('UPDATE profiles SET is_banned=false WHERE id=$1', [userId])
    await request('/api/admin/blogs', { anonymous: true, headers: { Authorization: 'Bearer ' + login.body.token } })
    await request('/api/admin/categories', { method: 'POST', body: { name: 'Blocked', slug: 'blocked' }, headers: { Origin: 'https://evil.invalid' }, status: 401 })
    const category = await request('/api/admin/categories', { method: 'POST', body: { name: 'HTTP Fixture', slug: suffix, faqs: [{ question: 'Q', answer: 'A' }] }, status: 201 })
    categoryId = category.body.category.id
    assert.equal(category.body.category.faqs[0].question, 'Q')
    const player = await request('/api/admin/category-players', { method: 'POST', body: { category_id: categoryId, player_name: 'Fixture player' }, status: 201 })
    playerId = player.body.player.id
    assert.equal(player.body.player.category.id, categoryId)
    const image = await sharp({ create: { width: 2100, height: 100, channels: 3, background: '#0099ff' } }).png().toBuffer()
    const upload = new FormData(); upload.set('folder', 'test-images'); upload.set('file', new File([image], 'source.png', { type: 'image/png' }))
    const uploaded = await request('/api/upload', { method: 'POST', body: upload })
    mediaPath = uploaded.body.path
    assert.match(uploaded.body.url, /^\/uploads\/.+\.webp$/)
    const response = await fetch(base + uploaded.body.url)
    assert.equal(response.status, 200); assert.match(response.headers.get('cache-control'), /immutable/)
    const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
    assert.equal(metadata.format, 'webp'); assert.equal(metadata.width, 1920)
    assert.ok((await readFile(path.join(process.env.STORAGE_ROOT, 'media', mediaPath))).length > 0)
    const article = await request('/api/admin/blogs', { method: 'POST', body: { title: 'Fixture HTTP article', slug: suffix, content: '<p>HTTP smoke test content.</p>', status: 'published', category_id: categoryId, cover_image: uploaded.body.url }, status: 201 })
    articleId = article.body.article.id
    assert.equal(article.body.article.author_id, userId)
    assert.equal(article.body.article.is_news, false)
    await request(`/api/admin/blogs/${articleId}`, { method: 'PUT', body: { title: 'Updated HTTP article', slug: suffix, content: '<p>Updated HTTP smoke test content.</p>', status: 'published', category_id: categoryId } })
    const list = await request('/api/admin/blogs')
    assert.ok(list.body.blogs.some(b => b.id === articleId && b.author.id === userId))
    const rendered = await request(`/blog/${suffix}`)
    assert.match(rendered.body, /Updated HTTP article/)
    const checkArticle = async (section, opposite) => {
        const path = `/${section}/${suffix}`
        const { body } = await request(path, { headers: { 'User-Agent': 'Googlebot' } })
        const canonical = body.match(/<link rel="canonical" href="([^"]+)"/g)
        assert.equal(canonical?.length, 1)
        assert.ok(canonical[0].endsWith(path + '"'))
        const wrong = await fetch(base + `/${opposite}/${suffix}`, { redirect: 'manual' })
        assert.ok([301, 308].includes(wrong.status), `Wrong section returned ${wrong.status}`)
        assert.equal(new URL(wrong.headers.get('location'), base).pathname, path)
        const saved = (await request(`/api/admin/blogs/${articleId}`)).body.article
        assert.equal(saved.is_news, section === 'news')
        assert.ok(saved.canonical_url.endsWith(path))
        const { body: listing } = await request('/' + section)
        const { body: otherListing } = await request('/' + opposite)
        assert.ok(listing.includes(`href="${path}"`), `Missing ${path} in ${section} listing`)
        assert.ok(!otherListing.includes(`href="${path}"`), `Duplicate ${path} in ${opposite} listing`)
        const { body: sitemap } = await request('/sitemap.xml')
        assert.ok(sitemap.includes(path + '</loc>'))
        assert.ok(!sitemap.includes(`/${opposite}/${suffix}</loc>`))
    }
    await checkArticle('blog', 'news')
    const editArticle = changes => request(`/api/admin/blogs/${articleId}`, {
        method: 'PUT',
        body: { title: 'Updated HTTP article', slug: suffix, content: '<p>Section change fixture.</p>', status: 'published', category_id: categoryId, ...changes },
    })
    await editArticle({ is_news: true })
    await checkArticle('news', 'blog')
    // Editing without an explicit flag preserves the section even if a stale URL is supplied.
    await editArticle({ canonical_url: '/blog/' + suffix })
    await checkArticle('news', 'blog')
    await editArticle({ is_news: true, status: 'draft' })
    for (const section of ['blog', 'news']) {
        const { body: listing } = await request('/' + section)
        assert.ok(!listing.includes(`href="/${section}/${suffix}"`))
    }
    await editArticle({ is_news: false })
    await checkArticle('blog', 'news')
    const moved = await request('/blogs', { status: 301 })
    assert.equal(new URL(moved.response.headers.get('location'), base).pathname, '/blog')
    const custom = await request('/api/admin/pages', { method: 'POST', body: { title: 'Fixture page', slug: 'page-' + suffix, html_content: '<p>Persisted custom page fixture</p>', status: 'published' }, status: 201 })
    pageId = custom.body.page.id
    const page = await request('/page-' + suffix)
    assert.match(page.body, /Persisted custom page fixture/)
    const comment = await request('/api/blog/comments', { method: 'POST', body: { articleId, body: 'HTTP comment' } })
    assert.equal(comment.body.user_id, userId); assert.equal(comment.body.body, 'HTTP comment')
    await request('/api/blog/comments', { method: 'POST', body: { articleId, body: 'HTTP reply', parentId: comment.body.id } })
    const comments = await request('/api/blog/comments?articleId=' + articleId)
    assert.equal(comments.body.length, 2)
    for (let i = 0; i < 2; i++) {
        const like = await request('/api/blog/like', { method: 'POST', body: { articleId } })
        assert.equal(like.body.liked, i === 0); assert.equal(like.body.likes, i === 0 ? 1 : 0)
    }
    await request('/api/reactions', { method: 'POST', body: { contentId: comment.body.id, contentType: 'comment' } })
    await request('/api/track', { method: 'POST', body: { contentId: articleId } })
    assert.equal((await db.query('SELECT views FROM news WHERE id=$1', [articleId])).rows[0].views, 1)
    const form = new FormData(); form.set('file', new File(['verification fixture'], filename, { type: 'text/html' }))
    await request('/api/admin/site-files', { method: 'POST', body: form, status: 201 })
    assert.equal((await request('/' + filename)).body, 'verification fixture')
    await request('/api/admin/site-files?filename=' + filename, { method: 'DELETE' })
    await request('/api/site-files/' + filename, { status: 404 })
    const merchandise = await request('/api/merchandise', { method: 'POST', body: { name: 'HTTP shirt', price: 10, placements: ['http-test'] } })
    merchandiseId = merchandise.body.item.id
    assert.ok((await request('/api/merchandise?active=true&placement=http-test')).body.items.some(item => item.id === merchandiseId))
    const script = await request('/api/admin/site-scripts', { method: 'POST', body: { name: 'HTTP test', slug: suffix, script_type: 'meta', attributes: { name: 'test', content: 'yes' }, is_active: true }, status: 201 })
    scriptId = script.body.script.id
    assert.ok((await request('/api/site-scripts')).body.scripts.some(item => item.id === scriptId))
    const users = await request('/api/admin/users')
    assert.ok(users.body.users.every(user => !('password_hash' in user)))
    await request('/admin/dashboard')
    await request(`/api/admin/blogs/${articleId}`, { method: 'DELETE' })
    await request(`/api/admin/pages/${pageId}`, { method: 'DELETE' })
    await request(`/api/merchandise?id=${merchandiseId}`, { method: 'DELETE' })
    await request(`/api/admin/category-players/${playerId}`, { method: 'DELETE' })
    await request(`/api/admin/categories/${categoryId}`, { method: 'DELETE' })
    await request(`/api/admin/site-scripts?id=${scriptId}`, { method: 'DELETE' })
    await request('/api/auth/signout', { method: 'POST' }); cookie = ''
    await request('/api/auth/me', { status: 401 })
    console.log('HTTP smoke passed: JWT cookies/bearer, permissions, CMS, rendering, WebP, verification files, comments/replies, likes, views and signout.')
    if (process.env.RETAIN_SMOKE_MEDIA === '1') console.log('Persistence probe URL:', uploaded.body.url)
} finally {
    if (articleId) { await db.query('DELETE FROM reactions WHERE content_id=$1 OR content_id IN (SELECT id FROM comments WHERE content_id=$1)', [articleId]); await db.query('DELETE FROM comments WHERE content_id=$1', [articleId]); await db.query('DELETE FROM analytics_events WHERE content_id=$1', [articleId]); await db.query('DELETE FROM news WHERE id=$1', [articleId]) }
    if (pageId) await db.query('DELETE FROM custom_pages WHERE id=$1', [pageId])
    if (merchandiseId) await db.query('DELETE FROM merchandise WHERE id=$1', [merchandiseId])
    if (playerId) await db.query('DELETE FROM category_players WHERE id=$1', [playerId])
    if (scriptId) await db.query('DELETE FROM site_scripts WHERE id=$1', [scriptId])
    if (categoryId) await db.query('DELETE FROM news_categories WHERE id=$1', [categoryId])
    if (userId) await db.query('DELETE FROM profiles WHERE id=$1', [userId])
    if (mediaPath && process.env.RETAIN_SMOKE_MEDIA !== '1') await unlink(path.join(process.env.STORAGE_ROOT, 'media', mediaPath)).catch(() => {})
    await unlink(path.join(process.env.STORAGE_ROOT, 'site-files', filename)).catch(() => {})
    await db.end()
}
