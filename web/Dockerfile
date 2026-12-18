# Web image for monorepo-release.yml (web-path: web). Build context: repo root.
# Rendered from webtree-dev-standards-k8s weaver/tanstack-web-scaffold, with
# the web app at web/ instead of apps/web. Reference: Web-tree/make-local
# apps/web/Dockerfile.
# Needs root package.json `packageManager` and the isolated bun linker
# (bunfig.toml), which creates web/node_modules.
#
# Pinned, not a floating tag; let Renovate move it.
FROM oven/bun:1.4.5-alpine AS base
ENV BUN_INSTALL_GLOBAL_STORE=0

FROM base AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN --mount=type=cache,id=bun-install-cache-alpine,target=/root/.bun/install/cache,sharing=locked \
    bun add turbo -g
COPY . .
RUN turbo prune konfig-web --docker

FROM base AS installer
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY --from=builder /app/out/json/ .
# turbo prune emits a lockfile subset that bun's --frozen-lockfile rejects.
COPY --from=builder /app/bun.lock ./bun.lock
COPY --from=builder /app/bunfig.toml ./bunfig.toml
RUN --mount=type=cache,id=bun-install-cache-alpine,target=/root/.bun/install/cache,sharing=locked \
    bun install --ignore-scripts

COPY --from=builder /app/out/full/ .
ARG TURBO_API
ARG TURBO_TEAM
# Without this ARG reaching `bun run build`, vite bakes base='/' and every
# asset 404s: the pod serves no static files.
ARG CDN_ORIGIN
RUN --mount=type=secret,id=TURBO_TOKEN \
    TURBO_TOKEN="$(cat /run/secrets/TURBO_TOKEN 2>/dev/null || true)" \
    TURBO_API="${TURBO_API}" \
    TURBO_TEAM="${TURBO_TEAM}" \
    CDN_ORIGIN="${CDN_ORIGIN}" \
    bun run build

# Keep devDependencies out of the runtime image. Prune leaves dangling links;
# the find removes them (busybox find has no -xtype).
RUN bun prune --production && \
    find node_modules web/node_modules -type l ! -exec test -e {} \; -delete

# Client bundle for the CDN upload (the workflow builds --target assets).
# Must stay ABOVE runner: the last stage is the server image.
FROM scratch AS assets
COPY --from=installer /app/web/dist/client /

FROM oven/bun:1.4.5-alpine AS runner
WORKDIR /app
RUN addgroup --system --gid 1001 appgroup && \
    adduser --system --uid 1001 appuser && \
    apk add --no-cache curl
USER appuser

# --link keys each layer on its source alone, so unchanged node_modules stay
# cached even though dist changes every build (CDN_ORIGIN carries the version).
# Vite SSR externalizes react & co: web/node_modules must ship.
COPY --link --from=installer --chown=1001:1001 /app/node_modules ./node_modules
COPY --link --from=installer --chown=1001:1001 /app/web/node_modules ./web/node_modules
COPY --link --from=installer --chown=1001:1001 /app/web/dist ./web/dist
COPY --link --from=installer --chown=1001:1001 /app/web/package.json ./web/package.json

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
CMD ["bun", "run", "web/dist/server/server.js"]
