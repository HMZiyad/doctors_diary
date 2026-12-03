# ---- base ----
FROM node:22.14.0-alpine AS base
WORKDIR /app
RUN corepack enable

# ---- deps ----
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/ui/package.json ./packages/ui/
RUN pnpm install --frozen-lockfile

# ---- dev ----
FROM deps AS dev
COPY packages/config ./packages/config
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
RUN pnpm --filter @dental-crm/shared build
EXPOSE 4000
CMD ["sh", "-c", "pnpm --filter @dental-crm/shared build && pnpm --filter @dental-crm/api dev"]

# ---- build ----
FROM deps AS build
COPY packages/config ./packages/config
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
RUN pnpm --filter @dental-crm/shared build && pnpm --filter @dental-crm/api build
RUN pnpm --filter @dental-crm/api --prod deploy /prod/api

# ---- runtime ----
FROM node:22.14.0-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /prod/api ./
COPY --from=build --chown=app:app /app/apps/api/dist ./dist
USER app
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1
CMD ["node", "dist/main.js"]
