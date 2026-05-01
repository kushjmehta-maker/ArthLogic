# @arthlogic/notification-service

Notification Service — email (SMTP/Mailhog), SMS, in-app, push notifications.

## Ports

| Port | Purpose |
|------|---------|
| 3008 | HTTP (Fastify) |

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
| PORT | No | HTTP listen port (default: 3008) |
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
pnpm --filter @arthlogic/notification-service dev

# Or from this directory
pnpm dev
```

## Docker

```bash
# Build from repo root (required — uses workspace dependencies)
docker build -f services/notification-service/Dockerfile -t arthlogic-notification-service .

# Run
docker run --env-file services/notification-service/.env.example -p 3008:3008 arthlogic-notification-service
```

## Tests

```bash
pnpm test
```
