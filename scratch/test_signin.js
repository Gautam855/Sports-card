// Tests the real HTTP sign-in endpoint without logging tokens or passwords.
async function main() {
  const { USER_EMAIL, USER_PASSWORD, SITE_URL = 'http://localhost:3000' } = process.env
  if (!USER_EMAIL || !USER_PASSWORD) throw new Error('Set USER_EMAIL and USER_PASSWORD')
  const response = await fetch(new URL('/api/auth/signin', SITE_URL), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: USER_EMAIL, password: USER_PASSWORD })
  })
  if (!response.ok) throw new Error(`Sign-in failed: HTTP ${response.status}`)
  const body = await response.json()
  console.log('Sign-in verified:', { id: body.user.id, role: body.user.role })
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
