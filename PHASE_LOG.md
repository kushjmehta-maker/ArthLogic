# Arthlogic — Phase Log

> Append-only record of what shipped in each phase, decisions made, and notes for future phases.

---

## Phase 1 — Monorepo + Core Infrastructure

**Date:** 2026-04-29  
**Status:** ✅ Complete

### What shipped

#### Workspace
- pnpm workspace + Turborepo monorepo (Node 20.x, pnpm 9.x)
- `pnpm-workspace.yaml` covering `services/*`, `libs/*`, `frontend/*`
- Root `package.json` with `dev`, `build`, `test`, `lint`, `typecheck`, `format`, `migrate`, `seed`, `verify` scripts
- `turbo.json` with `build`, `test`, `lint`, `typecheck`, `dev`, `migrate` pipelines
- `tsconfig.base.json` — strict ES2022 TypeScript, path aliases for `@arthlogic/*`

#### Code quality
- ESLint flat config (`eslint.config.js`) with `@typescript-eslint/recommended-strict` + import + node + promise plugins
- Prettier config + `.prettierignore`
- `.editorconfig`
- Husky pre-commit hook (lint-staged + typecheck)
- Commitlint (conventional commits)

#### Shared libraries
| Package | Purpose |
|---------|---------|
| `@arthlogic/common-types` | Money (paise bigint), Result type, enums (OrderState, OrderSide, etc.), Zod schemas, ISOTimestamp brand |
| `@arthlogic/logger` | Pino structured logger, PII masker, AsyncLocalStorage trace context, Fastify plugin |
| `@arthlogic/config` | Zod env loader (`loadConfig`), shared schemas (Postgres, Redis, Kafka, HTTP, JWT) |

#### Services — 11 Node.js + 2 Python
All services ship with:
- Fastify HTTP server (Node) / FastAPI (Python)
- `/healthz`, `/readyz`, `/metrics` endpoints
- Structured logger wired
- Config validated on boot (exits on invalid env)
- Graceful SIGTERM/SIGINT shutdown
- Dockerfile (multi-stage, distroless runtime)
- `.env.example`
- `README.md`
- `migrations/` directory

| Service | Port | Databases |
|---------|------|-----------|
| api-gateway | 3000 | Redis |
| auth-service | 3001 | Postgres + Redis |
| user-service | 3002 | Postgres + Redis |
| strategy-service | 3003 | Postgres + Kafka |
| risk-service | 3004 | Postgres + Redis + Kafka |
| order-service | 3005 | Postgres + Redis + Kafka |
| broker-service | 3006 | Postgres + Redis + Kafka |
| portfolio-service | 3007 | Postgres + Kafka |
| notification-service | 3008 | Postgres + Kafka + SMTP |
| billing-service | 3009 | Postgres + Kafka |
| _mock-broker | 3010 | None |
| strategy-engine (Python) | 4001 | Postgres + Kafka + Redis |
| backtesting-engine (Python) | 4002 | Postgres + S3/MinIO |

#### Local infra (Docker Compose)
- PostgreSQL 16 — 9 service databases + shared user `arthlogic_app`
- Redis 7 — sessions, cache, rate limits
- Redpanda (Kafka-compatible) — 9 Kafka topics pre-configured
- Redpanda Console — UI at http://localhost:8080
- MinIO — 3 buckets (reports, audit, kyc), accessible at http://localhost:9001
- Mailhog — SMTP stub + UI at http://localhost:8025
- Mock Broker — Kite Connect stub at :3010

#### Migrations (Phase 1)
- `auth-service`: `users`, `user_sessions`, `user_consents`, `audit_logs` tables + indexes + updated_at trigger
- All other services: `_health_check` table to validate DB connectivity

#### CI (GitHub Actions)
- `.github/workflows/ci.yml` — lint, typecheck, test, build (TS + Python) on every PR/push to main
- Docker image builds on main branch only

#### Makefile targets
`make up`, `make down`, `make logs`, `make migrate`, `make seed`, `make test`, `make fmt`, `make verify`, `make build-images`

#### Scripts
- `scripts/verify-healthz.ts` — health check all 13 services, exit 1 if any fail
- `scripts/seed.ts` — dev DB seed placeholder

### Decisions made

1. **Fastify over Express** — better TypeScript types, faster benchmarks, native async/await. Aligns with spec.
2. **`type: "module"` in all services** — ESM throughout; `NodeNext` module resolution.
3. **tsup for library builds** — fast, ESM+CJS dual output, DTS generation.
4. **Single Postgres user in dev** — `arthlogic_app` connects to all DBs locally. Production should use per-service roles (post-Phase 11 Terraform work).
5. **Redpanda not Kafka** — same wire protocol, faster startup, simpler local setup. Production uses MSK or self-managed Kafka per `docs/12-deployment-devops.md`.
6. **Distroless runtime image** — smaller attack surface vs alpine; no shell. Acceptable since Node 20 distroless images are well-maintained.
7. **Raw SQL migrations over ORM** — direct control, easier to review in compliance audits. Using node-pg-migrate as runner.

### Known gaps (addressed in later phases)

- Auth middleware not yet wired in api-gateway (Phase 2)
- Risk rule engine is a skeleton only (Phase 3)
- OMS state machine not implemented (Phase 4)
- Broker adapter (Zerodha) not implemented (Phase 5)
- Strategy execution not wired (Phase 6)
- Backtesting logic not implemented (Phase 7)
- No frontend (Phase 9)

---
