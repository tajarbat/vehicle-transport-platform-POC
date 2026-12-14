# syntax=docker/dockerfile:1.7
# Next.js frontend — standalone output. Build context: repository root.

ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS base
RUN apk add --no-cache libc6-compat tini \
 && npm install -g pnpm@10.12.1 \
 && npm cache clean --force
ENV CI=true PNPM_STORE_DIR=/pnpm/store NEXT_TELEMETRY_DISABLED=1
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
    pnpm install --frozen-lockfile --filter "@vtp/web..." --store-dir /pnpm/store

FROM deps AS build
# Internal URL the Next.js server proxies /backend/* to (Docker network DNS name).
ARG API_INTERNAL_URL=http://api:3001
ENV API_INTERNAL_URL=${API_INTERNAL_URL}
COPY packages/config packages/config
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @vtp/shared build && pnpm --filter @vtp/web build

FROM deps AS dev
ARG API_INTERNAL_URL=http://api:3001
ENV API_INTERNAL_URL=${API_INTERNAL_URL}
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @vtp/shared build && chown -R node:node /app/apps/web
USER node
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["pnpm", "dev"]

FROM ${NODE_IMAGE} AS prod
RUN apk add --no-cache tini
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/healthz >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/web/server.js"]
