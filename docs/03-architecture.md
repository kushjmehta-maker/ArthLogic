# 03 — Architecture

## Style
- **Modular monorepo, microservice runtime.** Clear service boundaries,
  but everything ships from one repo with shared types and CI.
- **Event-driven core** (Kafka) for trade flow; synchronous HTTP for
  read-mostly user APIs.
- **Stateless services** wherever possible; persistent state in Postgres,
  Redis, or Kafka.
- **Idempotent everywhere** in the order path.

## Service map

```
                         ┌────────────────────────┐
   Mobile / Web   ─────► │     api-gateway (TS)   │
                         └────────────┬───────────┘
                                      │
            ┌─────────────┬───────────┼────────────┬───────────┐
            ▼             ▼           ▼            ▼           ▼
       auth-service  user-service strategy-svc  order-svc  portfolio-svc
            │             │           │            │           │
            └──────┐      │           ▼            │           │
                   ▼      │      risk-service ◄────┤           │
              session/   │           │             │           │
              redis      ▼           ▼             ▼           ▼
                       postgres   strategy-     broker-     kafka topics
                       master     engine (py)   service       │
                                  + backtest                  │
                                  -engine (py)                ▼
                                                       notification-svc
                                                       billing-service
```

### Services (Node.js + TypeScript unless noted)

| Service             | Purpose                                                 |
| ------------------- | ------------------------------------------------------- |
| api-gateway         | Auth check, rate limit, request routing, OpenAPI proxy  |
| auth-service        | Signup/login, JWT, sessions, MFA, password reset        |
| user-service        | Profile, risk profile, preferences, KYC linkage         |
| strategy-service    | Strategy CRUD, deployment lifecycle, version metadata   |
| risk-service        | Pre-trade rule engine + live monitor; **mission critical** |
| order-service (OMS) | Order state machine, idempotency, reconciliation        |
| broker-service      | Broker adapters (Zerodha first), token mgmt, rate limit |
| portfolio-service   | Positions, holdings, P&L attribution                    |
| notification-service| Email, SMS, in-app, push                                |
| billing-service     | Subscriptions, invoices, GST                            |
| **strategy-engine** (Python) | Schedule + run strategies, emit intents        |
| **backtesting-engine** (Python) | Run historical sims, compute metrics        |

## Communication patterns

| Path                                    | Pattern         | Why                                              |
| --------------------------------------- | --------------- | ------------------------------------------------ |
| Browser → api-gateway                    | HTTPS / REST    | Standard request/response                        |
| api-gateway → service                    | gRPC or HTTP    | Internal mesh; gRPC for hot paths                |
| Strategy engine → OMS                   | Kafka           | Decouple, replayable                             |
| OMS → Broker                            | HTTP            | Sync, but with retries + circuit breaker         |
| Broker webhook → Broker service         | HTTP            | Then fan out via Kafka                           |
| Risk events → all listeners             | Kafka           | Audit + alerting + UI updates                    |
| Market ticks → strategy engine          | WebSocket / Kafka | Low-latency fanout                             |

## Kafka topics

| Topic                | Producers          | Consumers                              | Retention |
| -------------------- | ------------------ | -------------------------------------- | --------- |
| market_ticks         | broker-service     | strategy-engine, ui-streaming          | 1 day     |
| strategy_signals     | strategy-engine    | order-service                          | 7 days    |
| order_intents        | order-service      | risk-service                           | 7 days    |
| order_events         | order-service      | portfolio-service, notification-service, audit | 30 days |
| trade_events         | order-service      | portfolio-service, billing-service     | 30 days   |
| risk_events          | risk-service       | notification-service, audit            | 90 days   |
| user_notifications   | notification-svc   | (sink: email, sms, push, websocket)    | 7 days    |
| broker_health        | broker-service     | risk-service, ops-alerting             | 7 days    |
| audit_log            | all                | audit-sink (S3 + warehouse)            | 365 days+ |

All event payloads use **versioned Avro/JSON-Schema**. A `schemas/`
directory holds the registry. Breaking changes require a new topic
version (e.g., `order_events.v2`).

## Data stores

| Store        | Purpose                                                         |
| ------------ | --------------------------------------------------------------- |
| PostgreSQL   | Master relational (users, orders, strategies, billing)          |
| Redis        | Sessions, distributed locks, rate-limit counters, hot caches    |
| Kafka        | Event log + service-to-service messaging                        |
| S3 (MinIO local) | Backtest reports, exported statements, KYC docs (encrypted)|
| ClickHouse / TimescaleDB (Phase 11) | Tick/OHLC, analytics, dashboards    |

## Idempotency
- Every external write (broker order placement, payment) carries a
  client-generated UUID.
- Postgres has `UNIQUE(idempotency_key)` constraints.
- Redis SET NX EX is used as a short-lived lock for the duration of the
  external call.

## Error & retry policy
- Network errors → exponential backoff with jitter, max 5 attempts.
- 4xx → no retry except 408/429 with `Retry-After`.
- Broker `UNKNOWN` state → switch to reconciliation path; never assume
  failure.
- Circuit breaker on broker-service per broker, half-open after 30s.

## Authentication & authorization
- Public endpoints: only `/auth/signup`, `/auth/login`, `/auth/reset`,
  `/strategies/public-explorer`, marketing pages.
- Internal: JWT with short access (10 min) + refresh (7 days),
  device-bound. Session table in Postgres + Redis cache.
- Internal service-to-service: mTLS in production; signed JWTs in dev.
- RBAC roles: `user`, `admin`, `compliance`, `support`, `bot` (system).

## Configuration
- 12-factor: env vars at runtime, no config files committed.
- Local dev: `.env.example` per service committed; real `.env` gitignored.
- Prod: AWS Secrets Manager + IRSA (IAM roles for service accounts).

## Observability
- Logs: structured JSON, shipped to Loki via Vector.
- Metrics: Prometheus scrape, Grafana dashboards per service.
- Traces: OpenTelemetry → Jaeger/Tempo. Trace ID propagated via
  `traceparent` header and Kafka header `x-trace-id`.
- SLOs (initial):
  - api-gateway p95 < 200ms, p99 < 500ms
  - order_intent → broker_acknowledged p95 < 800ms
  - order reconciliation lag < 60s
  - risk rule evaluation p99 < 50ms
- Alerting: PagerDuty (paid tier post-launch); Slack pre-launch.

## Local development
```bash
# bootstrap
pnpm install
pnpm bootstrap      # builds shared packages
docker compose up -d   # postgres, redis, redpanda (kafka), minio
pnpm dev            # runs all services with concurrently

# python services
cd python-services/strategy-engine && uv sync && uv run dev
cd python-services/backtesting-engine && uv sync && uv run dev
```

`pnpm test` and `pnpm lint` are the gate before any commit. CI runs
both plus type checks.

## Production topology (AWS Mumbai, ap-south-1)

```
Internet
  │
  ▼
CloudFront ── WAF
  │
  ▼
Application Load Balancer (TLS termination)
  │
  ▼
EKS cluster (multi-AZ)
  ├─ api-gateway (HPA)
  ├─ auth, user, strategy, risk, order, broker, portfolio, notification, billing
  ├─ strategy-engine (HPA on Kafka lag)
  └─ backtesting-engine (KEDA on queue depth)
  │
  ▼ (mTLS in mesh)
RDS Postgres (Multi-AZ, encrypted, automated backups)
ElastiCache Redis (cluster mode, encrypted)
MSK (Kafka) or self-managed
S3 (encrypted) for reports + audit cold storage
Secrets Manager + KMS
```

DR: Hyderabad (ap-south-2) read replicas + S3 cross-region.

## Why this architecture (vs alternatives)

| Decision                | Why                                                                   |
| ----------------------- | --------------------------------------------------------------------- |
| Microservices, not monolith | Different services have different scaling profiles and failure modes; risk and OMS need independent guarantees |
| Node.js for app services | Best-in-class TypeScript ecosystem; fast iteration; team-of-one productivity |
| Python for quant        | Domain libraries (pandas, statsmodels, vectorbt, scipy)               |
| Kafka over RabbitMQ      | Replayability is mandatory for audit + reconciliation                 |
| Postgres as primary     | Strong consistency, JSONB for flex, proven at scale                   |
| Self-managed K8s on EKS | Multi-broker future + on-prem white-label needs portability           |
| Avoid serverless for hot paths | Cold starts unacceptable on order path; serverless OK for billing webhooks |
