# syntax=docker/dockerfile:1.7
# NestJS API — multi-stage build. Build context: repository root.
# Also used by the `db-init` service (Prisma migrations + seed).

ARG NODE_IMAGE=node:22-alpine

# ── base: runtime OS packages + pinned pnpm ─────────────────────────────────
FROM ${NODE_IMAGE} AS base
RUN apk add --no-cache openssl libc6-compat tini \
 && npm install -g pnpm@10.12.1 \
 && npm cache clean --force
ENV CI=true PNPM_STORE_DIR=/pnpm/store NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# ── deps: install workspace dependencies from the lockfile only ─────────────
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/database/package.json packages/database/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@vtp/api..." --store-dir /pnpm/store

# ── build: compile shared packages, generate Prisma client, build the API ───
FROM deps AS build
COPY packages/config packages/config
COPY packages/shared packages/shared
COPY packages/database packages/database
COPY apps/api apps/api
RUN pnpm --filter @vtp/shared build \
 && pnpm --filter @vtp/database build \
 && pnpm --filter @vtp/api build
# Drop dev dependencies (TypeScript, Nest CLI, …) for a lean runtime tree.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter "@vtp/api..." --store-dir /pnpm/store \
 && rm -rf apps/api/src packages/shared/src packages/database/src

# ── dev: hot-reload target used by docker-compose.dev.yml ───────────────────
FROM deps AS dev
COPY packages packages
COPY apps/api apps/api
RUN pnpm --filter @vtp/shared build && pnpm --filter @vtp/database build \
 && mkdir -p /app/uploads && chown -R node:node /app
USER node
WORKDIR /app/apps/api
CMD ["pnpm", "dev"]

# ── prod: minimal, non-root runtime ─────────────────────────────────────────
FROM base AS prod
ENV NODE_ENV=production UPLOAD_DIR=/app/uploads
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
WORKDIR /app/apps/api
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3001/api/health >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
