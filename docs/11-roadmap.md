# 11 — Roadmap & Milestones

## Top-level timeline (12 months)

| Month | Milestone                                                               |
| ----- | ----------------------------------------------------------------------- |
| 0     | Plan + Claude Code prompts complete (this repo)                         |
| 1     | Phase 1+2 done: monorepo, infra, auth + user (Claude Code)              |
| 2     | Phase 3+4: risk engine + OMS                                            |
| 3     | Phase 5+6: broker integration + strategy engine, internal alpha         |
| 4     | Phase 7+8: backtesting + portfolio + notifications + billing            |
| 5     | Phase 9: web frontend; closed beta with 50 users                        |
| 6     | Phase 10+11: admin/compliance + AWS deploy; **public soft launch**      |
| 7     | Add second broker (AngelOne); RA application filed                      |
| 8     | Performance optimisations; strategy marketplace v1                      |
| 9     | Phase 12: mobile app (RN), iOS+Android closed beta                      |
| 10    | Mobile public launch                                                    |
| 11    | Multi-asset (commodities pilot); enterprise plan + white-label          |
| 12    | RIA application (if posture chosen); Series A fundraise                 |

## Hiring plan (aligned to phases)
| Month | Hire                          | Why                                      |
| ----- | ----------------------------- | ---------------------------------------- |
| 0     | Founder (you)                 | Vision, sales, fundraising               |
| 1     | Eng #1 (full-stack TS + infra)| Phase 1–4 builder                        |
| 3     | Quant #1 (Python, micro)      | Strategy engine + backtester             |
| 4     | Designer (PT)                 | UX for beginner mode + onboarding        |
| 5     | Eng #2 (frontend + RN)        | Web + then mobile                        |
| 6     | CS / Support                  | Closed beta support                      |
| 7     | Marketing / content           | SEO + creator partnerships               |
| 9     | Compliance / RIA-experienced  | RA / RIA application owner               |
| 10    | SRE / Platform                | Production reliability                   |
| 12    | Lawyer (in-house)             | Once revenue ≥ ₹5 cr ARR                 |

## Engineering phases (detail)

### Phase 0 — Plan + prompts (✅ done by this repo)

### Phase 1 — Monorepo + infra (1–2 weeks)
- Turborepo or pnpm workspace monorepo
- 10 service skeletons + 2 Python services
- Postgres, Redis, Kafka, MinIO via docker-compose
- Shared logger, common-types, config packages
- Health checks + base routes + Dockerfiles
- CI scaffolding (GitHub Actions)

### Phase 2 — Auth + user (1–2 weeks)
- Email/password + JWT access/refresh
- Password reset
- 2FA-ready (TOTP)
- Device tracking, login rate limiting
- User profile, risk profile, preferences

### Phase 3 — Risk engine (1–2 weeks)
- Pre-trade rule engine
- Strategy / account / position level rules
- Live monitoring loop
- Kill switch
- Risk events store

### Phase 4 — Order management system (2 weeks)
- Order state machine (11 states)
- Idempotent order placement
- Redis locks + Kafka events
- Reconciliation + webhook ingestion
- Order audit trail

### Phase 5 — Broker integration (1–2 weeks)
- Adapter interface
- Zerodha Kite Connect implementation
- OAuth + token refresh
- Order/position/holdings/margins
- Circuit breaker + rate limit handling

### Phase 6 — Strategy engine (2 weeks)
- FastAPI service
- Worker system
- 6–10 sample strategies (see `08-strategy-catalog.md`)
- Kafka producer/consumer

### Phase 7 — Backtesting engine (2 weeks)
- Vectorised historical sim
- Slippage + brokerage model
- Equity curve + metrics
- Versioned reports stored in S3

### Phase 8 — Portfolio + notifications + billing (2 weeks)
- Live positions / holdings / P&L attribution
- In-app, email, SMS notifications
- Razorpay subscription billing
- GST-ready invoices

### Phase 9 — Web frontend (2–3 weeks)
- Next.js app
- Onboarding flow + KYC
- Beginner mode + advanced mode + manual mode
- Strategy explorer + backtests
- Portfolio dashboard
- Admin/auth flows

### Phase 10 — Admin + compliance console (1–2 weeks)
- Internal admin app
- Audit log explorer
- Risk breach explorer
- Order investigator
- Strategy version control viewer

### Phase 11 — AWS deploy + observability (2 weeks)
- EKS cluster + ArgoCD
- RDS Postgres, ElastiCache, MSK or self-hosted Kafka
- Prometheus + Grafana + Loki + OpenTelemetry
- WAF + secrets manager + KMS

### Phase 12 — Mobile app (3–4 weeks)
- React Native + Expo
- Reuse all backend APIs
- Push notifications
- Biometric auth + secure storage

## Definition of "ready to launch"
| Gate                                       | Owner          |
| ------------------------------------------ | -------------- |
| 100% test coverage on risk engine + OMS    | Eng            |
| Reconciliation job green for 14 days       | SRE            |
| Compliance counsel sign-off                | Compliance     |
| Privacy policy + ToS published             | Legal          |
| Razorpay live mode + invoicing tested      | Billing        |
| Kill switch tested in staging end-to-end   | Eng + product  |
| Disaster recovery runbook                  | SRE            |
| User support SLA agreed                    | CS             |
| 50 closed-beta users with positive NPS     | Product        |

## Post-launch (months 7–12)
- Multi-broker (AngelOne, then Dhan/Upstox)
- Strategy marketplace v1 — third-party authors with rev share
- Mobile launch
- B2B white-label pilot with one broker
- Series A storyline based on retention + LTV/CAC
