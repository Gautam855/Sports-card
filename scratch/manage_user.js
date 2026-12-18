// Explicit operator utility; never run automatically during deployment.
// Supply DATABASE_URL, USER_EMAIL, USER_NAME, USER_PASSWORD and USER_ROLE privately.
const { Client } = require('pg')
const bcrypt = require('bcryptjs')
async function main() {
  const { DATABASE_URL, USER_EMAIL, USER_NAME, USER_PASSWORD, USER_ROLE = 'user' } = process.env
  if (!DATABASE_URL || !USER_EMAIL || !USER_NAME || !USER_PASSWORD) throw new Error('Set DATABASE_URL, USER_EMAIL, USER_NAME and USER_PASSWORD')
  if (!['user', 'editor', 'admin', 'super_admin'].includes(USER_ROLE)) throw new Error('Invalid USER_ROLE')
  const client = new Client({ connectionString: DATABASE_URL })
  try {
    await client.connect()
    const hash = await bcrypt.hash(USER_PASSWORD, 12)
    await client.query(`INSERT INTO profiles(email,username,display_name,password_hash,role) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (email) DO UPDATE SET display_name=EXCLUDED.display_name,password_hash=EXCLUDED.password_hash,role=EXCLUDED.role,updated_at=now()`,
      [USER_EMAIL.toLowerCase(), USER_NAME.toLowerCase(), USER_NAME, hash, USER_ROLE])
    console.log('Profile saved')
  } finally { await client.end() }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
