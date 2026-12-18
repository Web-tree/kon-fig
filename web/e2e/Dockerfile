# Smoke runner for Kargo's staging verification, pushed as
# ghcr.io/web-tree/kon-fig/e2e-runner:v<release> by monorepo-release.yml
# (e2e-runner job). Build context: repo root. The AnalysisTemplate sets
# BASE_URL and appends spec paths from spec.promotion.smoke.specs as args.
FROM oven/bun:1.4.5-slim AS installer
WORKDIR /e2e
COPY web/e2e/package.json web/e2e/bun.lock ./
RUN bun install --frozen-lockfile --production --ignore-scripts

# Browsers come baked into the base image. Its tag must equal
# web/e2e/package.json's @playwright/test.
FROM mcr.microsoft.com/playwright:v1.65.1-noble
WORKDIR /e2e
COPY --from=installer /e2e/node_modules ./node_modules
COPY web/e2e/ ./
# Fails the build when the base image's browsers don't match @playwright/test.
# Playwright writes test-results/ next to its config, so the user must own /e2e.
RUN node -e "require('@playwright/test').chromium.launch().then((b) => b.close())" && \
    chown pwuser:pwuser /e2e
USER pwuser
ENV CI=true
# A run that matches no spec must fail: never add --pass-with-no-tests.
ENTRYPOINT ["node", "node_modules/.bin/playwright", "test", "--project=chromium"]
