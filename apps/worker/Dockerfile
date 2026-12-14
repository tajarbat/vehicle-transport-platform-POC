# syntax=docker/dockerfile:1.7
# BullMQ worker — multi-stage build. Build context: repository root.

ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS base
RUN apk add --no-cache openssl libc6-compat tini \
 && npm install -g pnpm@10.12.1 \
 && npm cache clean --force
ENV CI=true PNPM_STORE_DIR=/pnpm/store
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/database/package.json packages/database/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@vtp/worker..." --store-dir /pnpm/store

FROM deps AS build
COPY packages/config packages/config
COPY packages/shared packages/shared
COPY packages/database packages/database
COPY apps/worker apps/worker
RUN pnpm --filter @vtp/shared build \
 && pnpm --filter @vtp/database build \
 && pnpm --filter @vtp/worker build
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter "@vtp/worker..." --store-dir /pnpm/store \
 && rm -rf apps/worker/src packages/shared/src packages/database/src

FROM deps AS dev
COPY packages packages
COPY apps/worker apps/worker
RUN pnpm --filter @vtp/shared build && pnpm --filter @vtp/database build && pnpm --filter @vtp/worker build \
 && chown -R node:node /app/apps/worker
USER node
WORKDIR /app/apps/worker
CMD ["pnpm", "dev"]

FROM base AS prod
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app /app
USER node
WORKDIR /app/apps/worker
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=3 \
  CMD node dist/healthcheck.js || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
