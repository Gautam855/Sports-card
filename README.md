# Sports media platform

Next.js 16 sports publishing site with PostgreSQL, custom JWT authentication, local WebP media storage and Docker deployment.

- [Deployment and operations](DEPLOYMENT.md)
- [Database and media migration](scripts/migrate-from-supabase/README.md)
- [Environment template](.env.example)
- [Fresh PostgreSQL schema](db/init.sql)
- [Verification results and remaining live checks](VERIFICATION.md)

Run `npm ci`, configure a private `.env` using `.env.example`, initialize PostgreSQL with `db/init.sql`, then run `npm run dev`.
