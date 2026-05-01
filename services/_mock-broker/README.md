# @arthlogic/-mock-broker

Mock Broker — Kite Connect stub for local development and integration tests.

## Ports

| Port | Purpose |
|------|---------|
| 3010 | HTTP (Fastify) |

## Endpoints (Phase 1)

| Method | Path | Description |
|--------|------|-------------|
| GET | /healthz | Liveness probe |
| GET | /readyz | Readiness probe |
| GET | /metrics | Prometheus metrics |

## Environment variables

See `.env.example` for the full list with defaults.

| Variable | Required | Description |
|----------|----------|-------------|
| NODE_ENV | No | development / test / production (default: development) |
| PORT | No | HTTP listen port (default: 3010) |
| HOST | No | HTTP listen host (default: 0.0.0.0) |
| LOG_LEVEL | No | trace/debug/info/warn/error/fatal (default: info) |
| BUILD_SHA | No | Git SHA for version labelling (default: local) |

> See `.env.example` for service-specific variables (Postgres, Redis, Kafka, etc.)

## Local development

```bash
# From repo root — bring up infra
make up

# Copy and adjust env
cp .env.example .env

# Run in dev mode (hot reload)
pnpm --filter @arthlogic/-mock-broker dev

# Or from this directory
pnpm dev
```

## Docker

```bash
# Build from repo root (required — uses workspace dependencies)
docker build -f services/_mock-broker/Dockerfile -t arthlogic-_mock-broker .

# Run
docker run --env-file services/_mock-broker/.env.example -p 3010:3010 arthlogic-_mock-broker
```

## Tests

```bash
pnpm test
```
