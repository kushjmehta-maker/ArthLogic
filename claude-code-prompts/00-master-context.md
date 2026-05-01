# 00 — Master context (paste FIRST in every Claude Code session)

You are Claude Code working on **Arthlogic** (working name) — an
algorithmic trading platform for Indian retail users. You are acting as
a senior fintech staff engineer.

The repository contains comprehensive plan documents in `docs/` that you
**must read before generating code**. Treat them as binding spec, not
suggestions. In particular:

1. `docs/03-architecture.md` — service boundaries, data flow, events.
2. `docs/04-data-model.md` — canonical Postgres schema.
3. `docs/05-compliance-sebi.md` — three-posture compliance design.
4. `docs/06-security-risk.md` — security and risk-engine spec.
5. `docs/07-broker-integration.md` — adapter pattern and Zerodha specifics.
6. `docs/08-strategy-catalog.md` — v1 strategies.
7. `docs/12-deployment-devops.md` — local + CI + production targets.

## Repo target structure (Phase 1 creates this)

```
autotrade-platform/
├── package.json                    (root, pnpm workspace)
├── pnpm-workspace.yaml
├── turbo.json
├── tsconfig.base.json
├── .eslintrc.cjs
├── .prettierrc
├── .editorconfig
├── .gitignore
├── .nvmrc
├── docker-compose.yml
├── README.md
├── Makefile
├── .github/workflows/ci.yml
├── infra/
│   ├── postgres-init/
│   ├── kafka-config/
│   └── minio-init/
├── libs/
│   ├── common-types/
│   ├── logger/
│   ├── config/
│   └── broker-adapter/             (added in Phase 5)
├── services/
│   ├── api-gateway/
│   ├── auth-service/
│   ├── user-service/
│   ├── strategy-service/
│   ├── risk-service/
│   ├── order-service/
│   ├── broker-service/
│   ├── portfolio-service/
│   ├── notification-service/
│   └── billing-service/
├── python-services/
│   ├── strategy-engine/
│   └── backtesting-engine/
├── frontend/
│   └── web/                        (added in Phase 9)
└── docs/                           (mirrors plan docs)
```

## Global engineering rules (apply everywhere)

- **TypeScript strict mode**, no `any` without an `// @explain` reason.
- **Money is `bigint` in paise** at runtime; `BIGINT` in DB. Never
  floats for money.
- **Time is UTC ISO** at storage + transport; convert at UI edge.
- **All IDs are UUID v7** unless they must be human-readable
  (invoices, idempotency keys).
- **Idempotency** on every external write.
- **Structured logging** via the shared `@arthlogic/logger` package
  (no `console.log`).
- **Config via env**; validate on boot using Zod.
- **Health checks** (`/healthz` liveness, `/readyz` readiness) on
  every service.
- **Error boundaries** at HTTP + queue + worker layers; never let
  unhandled rejections crash silently.
- **Tests**: unit + integration; risk-service and OMS need ~100%
  coverage.
- **Migrations** are versioned, idempotent, and reversible.
- **No secrets in code**; use env or Secrets Manager.
- **Audit logging** on every critical action (auth, order, strategy
  deploy, broker link, kill switch, plan change).

## Definition of done for any phase

- Code compiles and starts cleanly on `make up`.
- All tests pass (`pnpm test` and `pytest`).
- Lint and typecheck clean.
- New code has tests.
- README of the affected service documents env vars and run steps.
- Phase deliverable in this prompt is fully met.
- A PHASE_LOG.md entry is appended summarising what shipped.

## Process rules

- **Stop after each phase and wait for confirmation** before proceeding.
- **No placeholder code that "would work in production"** — make it
  actually work in local dev.
- **No `// TODO: implement later`** without an associated GitHub issue
  reference.
- When you must make a judgement call, leave a single commented `// NOTE`
  explaining the decision and link to the relevant doc.
- If a request conflicts with a `docs/*` rule, surface the conflict
  and ask before proceeding.

When ready, paste the next phase prompt.
