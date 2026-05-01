# Phase 1 — Monorepo + Core Infra

Build the production-quality monorepo foundation for Arthlogic. This is
the bedrock for every subsequent phase. Do not cut corners.

## Deliverables (must all be present and working)

### 1. Workspace
- pnpm workspace + Turborepo at the root (Node 20.x in `.nvmrc`).
- `pnpm-workspace.yaml` includes `services/*`, `libs/*`, `frontend/*`.
- Root `package.json` with scripts: `dev`, `build`, `test`, `lint`,
  `typecheck`, `format`, `migrate`, `seed`.
- `turbo.json` pipelines: `build`, `test`, `lint`, `typecheck`,
  `dev` (no-cache, persistent).
- `tsconfig.base.json` with strict, ES2022, paths for `@arthlogic/*`
  packages.
- Service-level `tsconfig.json` extending base.

### 2. Code quality config
- ESLint flat config (`eslint.config.js`) extending
  `@typescript-eslint/recommended-strict` + import + node + promise.
- Prettier config + `.prettierignore`.
- `.editorconfig`.
- `lint-staged` + `husky` pre-commit hook running lint + typecheck on
  staged files.
- `commitlint` with conventional commits.

### 3. Shared libraries
Three workspace packages, each fully built and consumable:

#### `libs/common-types`
- Pure TypeScript types/interfaces shared across services.
- Money type alias (paise as `bigint`), Money helpers (parseRupees,
  toPaise, toRupees, formatINR).
- ISO timestamp brand type.
- Result type (`Ok<T> | Err<E>`).
- Common enums (OrderState, OrderSide, Product, OrderType, AssetClass,
  Exchange, Segment).
- Zod schemas for the most common DTOs (User, OrderIntent, etc.).
- Build target: ESM + CJS dual; `package.json` exports map.

#### `libs/logger`
- Structured JSON logger built on **pino**.
- Adds: service name, env, traceId (from AsyncLocalStorage),
  request id, version (git SHA via `BUILD_SHA` env var).
- PII masking middleware: regex masks for email, phone (E.164),
  PAN, Aadhaar, full card numbers, JWT-looking strings.
- Integrations: Express middleware, NestJS interceptor (placeholder),
  fastify plugin.
- Usage:
  ```ts
  import { createLogger } from "@arthlogic/logger";
  const log = createLogger("auth-service");
  log.info({ userId }, "user signed in");
  ```

#### `libs/config`
- Zod-based env loader. Each service exports a `config.ts` declaring
  its schema; `loadConfig(schema)` validates `process.env` on boot
  and exits with a clear message on missing/invalid values.
- Includes shared schemas: PostgresConfig, RedisConfig, KafkaConfig,
  HttpServerConfig, ObservabilityConfig.

### 4. Services (10 Node.js services + 2 Python services)

For each Node service in `services/*`:
- TypeScript strict.
- HTTP server using **Fastify** (faster + better TS than Express).
- `/healthz` liveness (always 200 if process is up).
- `/readyz` readiness (checks DB/Redis if applicable).
- `/metrics` Prometheus endpoint via `prom-client`.
- Graceful shutdown on SIGTERM/SIGINT.
- Wired logger from `@arthlogic/logger`.
- Wired config from `@arthlogic/config`.
- `Dockerfile` (multi-stage, distroless final).
- Service-level `README.md` documenting env vars and run.
- A `src/index.ts` that boots cleanly and prints "ready" with port.

Services: `api-gateway`, `auth-service`, `user-service`,
`strategy-service`, `risk-service`, `order-service`, `broker-service`,
`portfolio-service`, `notification-service`, `billing-service`.

For api-gateway specifically, scaffold a reverse proxy using
`@fastify/http-proxy` with a routing table read from env (no actual
auth check yet — that is Phase 2).

For each Python service in `python-services/*`:
- Python 3.12, **uv** for env + deps (`uv init`, `pyproject.toml`).
- FastAPI app with `/healthz`, `/readyz`, `/metrics` (prometheus_client).
- `uvicorn` runner.
- Structured logging with `structlog`.
- Pydantic settings from env.
- `Dockerfile`.
- `README.md`.

Python services: `strategy-engine`, `backtesting-engine`. Just
skeletons in this phase.

### 5. Local infra (`docker-compose.yml`)

- **postgres**: postgres:16, port 5432, persistent volume, init scripts
  in `infra/postgres-init/` that create one DB per service
  (`arthlogic_auth`, `arthlogic_user`, ..., `arthlogic_billing`) and
  a single shared user `arthlogic_app`. Each service connects to its
  own DB.
- **redis**: redis:7, port 6379, persistent volume.
- **redpanda**: redpandadata/redpanda:latest (Kafka-compatible), ports
  9092 (kafka), 8081 (schema registry placeholder).
- **redpanda-console**: visual Kafka UI on port 8080.
- **minio**: minio/minio:latest, ports 9000 (S3 API) + 9001 (console).
  Initial buckets: `arthlogic-reports`, `arthlogic-audit`,
  `arthlogic-kyc`.
- **mailhog**: mailhog/mailhog:latest, ports 1025 (SMTP) + 8025 (UI).
- **mock-broker**: a small Fastify service (added under
  `services/_mock-broker/`) that stubs the broker adapter interface
  for local development. Returns canned positions/margins; orders
  resolve in 200–500ms with configurable scenarios via headers.
- All containers on a `arthlogic-net` network.
- `.env.example` at root with all required values.

### 6. Migrations
- Use **node-pg-migrate** for TS services and **alembic** for Python
  services.
- Each TS service has `migrations/` and a `pnpm migrate` script.
- A root `make migrate` runs all migrations in dependency order.
- Phase 1 ships **only** the `users`, `audit_logs`, and one
  `_health_check` table per service to validate the DB connection.
  Subsequent phases add their tables.

### 7. CI scaffold (`.github/workflows/ci.yml`)
- Triggers: PR to main and push to main.
- Jobs:
  1. Setup pnpm + Node 20 + cache.
  2. `pnpm install --frozen-lockfile`.
  3. `pnpm lint` and `pnpm typecheck` and `pnpm test` in parallel.
  4. Build all services.
  5. (Optional) Build Docker images on main only.
- Use turbo cache via `actions/cache`.

### 8. Makefile + scripts
At repo root:
- `make up` — `docker compose up -d`
- `make down` — `docker compose down`
- `make logs` — tail
- `make seed` — seed DBs with minimal data
- `make migrate` — run all migrations
- `make test` — run all tests (TS + Python)
- `make fmt` — format

### 9. README.md (root)
- One-paragraph project overview pointing to `docs/`.
- Prerequisites (Node 20, pnpm, Docker, uv).
- Quickstart (clone, install, `make up`, visit http://localhost:8080).
- Service map table.
- Architecture diagram (ascii or link).

### 10. Health verification

A `scripts/verify-healthz.ts` that hits every service's `/healthz`
and reports green/red. Used in CI smoke tests and locally.

## Acceptance criteria

- `pnpm install` succeeds on a clean clone.
- `make up` brings all infra and services up; `make verify` returns
  all green.
- Visiting `http://localhost:3000/healthz` (api-gateway) returns 200.
- `pnpm test` passes; CI green on a fresh PR.
- All services have a Dockerfile that produces a working image.
- Phase 1 has zero placeholder service that crashes on boot.

## Output rules
- After scaffolding, print:
  - The folder tree (output of `tree -L 3 -I node_modules`).
  - The list of ports each service runs on.
  - A "next steps" block for Phase 2.
- Append a `PHASE_LOG.md` entry: phase 1, what shipped, decisions made.

## Stop after Phase 1 and wait for confirmation.
