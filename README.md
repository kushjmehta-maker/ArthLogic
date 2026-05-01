# Algo Trading Platform — India

> Working name: **Arthlogic** (alternates: AlgoArth, Quantleaf — see [`docs/09-brand-naming.md`](docs/09-brand-naming.md))

A trustworthy, SEBI-aware algorithmic trading platform that lets Indian retail
users invest and trade with minimal active involvement. Beginners get
goal-based automated strategies; advanced users get a strategy marketplace,
backtests, and manual trading. All execution happens through the user's own
broker account (Zerodha first, multi-broker thereafter), so the platform is a
pure technology + execution layer in v1 — not a custodian of funds.

This repository is the **single source of truth** for product, business, tech,
compliance, and ops. It is structured so that Claude Code can pick up any
phase and build it without further context.

---

## Repository layout

```
Algo Tarding Platform/
├── README.md                    ← you are here
├── CLAUDE.md                    ← project instructions for Claude
├── docs/                        ← business + product + tech + compliance plan
│   ├── 00-executive-summary.md
│   ├── 01-business-plan.md
│   ├── 02-product-spec.md
│   ├── 03-architecture.md
│   ├── 04-data-model.md
│   ├── 05-compliance-sebi.md
│   ├── 06-security-risk.md
│   ├── 07-broker-integration.md
│   ├── 08-strategy-catalog.md
│   ├── 09-brand-naming.md
│   ├── 10-financials.md
│   ├── 11-roadmap.md
│   └── 12-deployment-devops.md
└── claude-code-prompts/         ← paste these into Claude Code, one phase at a time
    ├── 00-master-context.md     ← paste FIRST in every Claude Code session
    ├── phase-01-monorepo-infra.md
    ├── phase-02-auth-user.md
    ├── phase-03-risk-engine.md
    ├── phase-04-order-management.md
    ├── phase-05-broker-integration.md
    ├── phase-06-strategy-engine.md
    ├── phase-07-backtesting-engine.md
    ├── phase-08-portfolio-notif-billing.md
    ├── phase-09-frontend-web.md
    ├── phase-10-admin-compliance.md
    ├── phase-11-deployment-aws.md
    └── phase-12-mobile-app.md
```

The eventual code monorepo (`autotrade-platform/`) is created by Phase 1.

---

## Quick start for the founder (you)

1. Read `docs/00-executive-summary.md` — the one-page TL;DR.
2. Read `docs/01-business-plan.md` and `docs/10-financials.md` for the
   commercial story (use these for investor / cofounder conversations).
3. Read `docs/05-compliance-sebi.md` before talking to any lawyer — it
   summarises the three SEBI postures we are designing toward and the
   decisions you will eventually need a counsel-of-record to make.
4. When you're ready to build, open Claude Code in this folder and paste
   `claude-code-prompts/00-master-context.md` followed by
   `claude-code-prompts/phase-01-monorepo-infra.md`. Wait for it to finish.
   Then paste phase 2, etc.

Each phase prompt is self-contained — it restates constraints so Claude
Code does not need the full doc tree loaded.

---

## Product principles (do not violate)

1. **No promised returns. Ever.** Marketing, UI, and emails must avoid
   "guaranteed", "assured", "fixed-return" framing. Past performance language
   must include explicit disclaimers.
2. **The platform is a technology provider, not a custodian.** User funds
   live in the user's broker demat / trading account. The platform never
   touches money flow except subscription / fee payments to itself.
3. **Every order is auditable, idempotent, and reversible where possible.**
   Risk engine runs *before* every order. Kill switch always wins.
4. **Transparency is non-negotiable.** Every strategy a user runs must show
   logic summary, risk metrics, max drawdown, and historical performance with
   disclaimers. Black-box models are not allowed in v1.
5. **Compliance posture is configurable.** The architecture must support all
   three SEBI postures (tech-only / RA / RIA) by config flag, so we don't
   have to rewrite when legal posture is finalised.

---

## Tech stack at a glance

| Layer            | Choice                                                |
| ---------------- | ----------------------------------------------------- |
| Backend services | Node.js + TypeScript (strict)                         |
| Strategy / quant | Python 3.12 + FastAPI                                 |
| Primary DB       | PostgreSQL 16                                         |
| Cache / locks    | Redis 7                                               |
| Event bus        | Kafka (Redpanda for local dev)                        |
| Object store     | S3 (MinIO for local dev)                              |
| Web frontend     | Next.js 14 + TypeScript + Tailwind + shadcn/ui        |
| Mobile           | React Native (Phase 12, post-MVP)                     |
| Containers       | Docker, Kubernetes-ready                              |
| Cloud            | AWS Mumbai (ap-south-1) primary, Hyderabad DR         |
| Observability    | OpenTelemetry, Prometheus, Grafana, Loki              |
| CI/CD            | GitHub Actions, ArgoCD                                |

Why this stack — see `docs/03-architecture.md`.

---

## Status

| Phase | Scope                                | State    |
| ----- | ------------------------------------ | -------- |
| 0     | Plan + Claude Code prompts           | ✅ done  |
| 1     | Monorepo + core infra                | ⏳ next  |
| 2     | Auth + user                          | pending  |
| 3     | Risk engine                          | pending  |
| 4     | Order management system              | pending  |
| 5     | Broker integration (Zerodha)         | pending  |
| 6     | Strategy engine (Python)             | pending  |
| 7     | Backtesting engine (Python)          | pending  |
| 8     | Portfolio + notifications + billing  | pending  |
| 9     | Web frontend                         | pending  |
| 10    | Admin + compliance console           | pending  |
| 11    | AWS deployment + observability       | pending  |
| 12    | Mobile app                           | pending  |

---

## Disclaimers (boilerplate — keep wherever it appears)

> Investments in securities markets are subject to market risks; read all the
> related documents carefully before investing. Past performance of any
> strategy is not an indicator of future returns. The platform does not
> guarantee profits and is not registered as a portfolio manager.
> Registration status with SEBI (RIA / RA) is disclosed in the user agreement
> and on every recommendation surface where applicable.
