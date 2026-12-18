# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

FROM dependencies AS tooling
RUN apk add --no-cache postgresql17-client && mkdir -p /app/storage/media /app/storage/site-files && chown -R 1001:1001 /app/storage
COPY scripts ./scripts
COPY db ./db
ENTRYPOINT ["node"]

FROM base AS builder
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_SITE_URL=https://www.sportslnv.com
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
# Database-backed pages render at request time; builds require no live secrets.
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 STORAGE_ROOT=/app/storage
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 --ingroup nodejs nextjs
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
RUN mkdir -p /app/storage/media /app/storage/site-files /app/.next/cache && chown -R nextjs:nodejs /app/storage /app/.next
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
