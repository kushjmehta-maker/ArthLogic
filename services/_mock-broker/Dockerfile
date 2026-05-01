# syntax=docker/dockerfile:1.7
# ── Stage 1: Build ────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.5 --activate

# Copy workspace manifests first (layer-cache friendly)
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY tsconfig.base.json ./

# Copy lib sources (dependencies of services)
COPY libs/ libs/

# Copy only this service
COPY services/_mock-broker/ services/_mock-broker/

RUN pnpm install --frozen-lockfile --filter @arthlogic/-mock-broker... 
RUN pnpm --filter @arthlogic/-mock-broker build

# ── Stage 2: Runtime (distroless for minimal attack surface) ──────────────────
FROM gcr.io/distroless/nodejs20-debian12 AS runtime
WORKDIR /app

ENV NODE_ENV=production

# Copy built artefacts and node_modules
COPY --from=builder /app/services/_mock-broker/dist ./dist
COPY --from=builder /app/services/_mock-broker/node_modules ./node_modules
COPY --from=builder /app/node_modules ./root_node_modules

EXPOSE 3010

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["/nodejs/bin/node", "-e", "require('http').get('http://localhost:3010/healthz', (r) => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"]

CMD ["dist/index.js"]
