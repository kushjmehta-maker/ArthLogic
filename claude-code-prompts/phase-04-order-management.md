# Phase 4 — Order Management System (OMS)

Build `order-service` with a full order state machine, idempotency,
reconciliation, and Kafka event flow. This is the system of record for
every trade attempt.

> Read `docs/03-architecture.md` and `docs/04-data-model.md` (orders,
> order_events, trades). Coordinate with risk-service from Phase 3 and
> the broker adapter interface that Phase 5 will implement
> (`docs/07-broker-integration.md`). For Phase 4 we use the
> `_mock-broker` service from Phase 1.

## Deliverables

### Order state machine
States and allowed transitions:

```
INTENT_CREATED ─► RISK_VALIDATED ─► OMS_ACCEPTED ─► SENT_TO_BROKER ─┬─► BROKER_ACKNOWLEDGED ─► PARTIALLY_FILLED ─► FILLED
                                                                    │                                            │
                                                                    │                                            └─► CANCELLED
                                                                    ├─► REJECTED
                                                                    └─► UNKNOWN_AT_BROKER ─► (reconciler) ─► ANY_TERMINAL
INTENT_CREATED ─► REJECTED              (risk BLOCK)
RISK_VALIDATED ─► FAILED_TO_SEND        (broker call exception)
```

Implement as a typed transition function with guards. Illegal
transitions throw and emit an `audit_logs` entry.

### Migrations
Add `orders`, `order_events`, `trades`, `webhook_events`.

### Public API
- `POST /orders/intent` — creates an order intent (called by
  strategy-engine via Kafka or by manual UI). Body validated with
  Zod, includes `idempotency_key`. Returns 202 + order id.
- `POST /orders/:id/cancel`
- `POST /orders/:id/modify` — limit price / quantity changes
- `GET /orders` — list with filters (user, deployment, status, range)
- `GET /orders/:id` — full state + transitions + trades
- `GET /orders/:id/audit` — append-only event log per order

### Internal flow
1. `intent` request → write `orders` (state=INTENT_CREATED) + first
   `order_events` row + audit. Idempotent via `idempotency_key`.
2. Call risk-service `/risk/evaluate` synchronously.
3. On PASS → state=RISK_VALIDATED → OMS_ACCEPTED.
4. Acquire Redis lock for `(broker_account, instrument)`; call
   broker-service.
5. On success → SENT_TO_BROKER → wait for postback / poll.
6. Postback handler in this service updates state to
   BROKER_ACKNOWLEDGED, PARTIALLY_FILLED, FILLED, REJECTED, etc.
7. Emit Kafka `order_events` and `trade_events` on every transition.

### Idempotency
- Reject duplicate `idempotency_key` with 409 + the existing order id.
- Composite uniqueness `(user_id, idempotency_key)`.
- Broker calls use the same `idempotency_key` as `tag` (Zerodha) when
  available.

### Reconciliation
- Background worker (separate consumer in same service) every 60s
  scans orders in non-terminal-but-stale states for >30s; queries
  broker `getOrder` and updates.
- 5-minute job scans positions and holdings vs broker; flags drift
  to ops dashboard (Phase 10).
- 15:35 IST daily job finalises any non-terminal orders.

### Webhook ingestion
- `POST /webhooks/zerodha/orders` — verify HMAC; insert
  `webhook_events`; dedup by `dedupe_key = order_id+status+filled_qty`;
  process in worker, update order; emit `order_events`.
- Out-of-order tolerance: do not regress to an earlier state if a
  later state already applied (compare event sequence + occurredAt).
- Endpoints for other brokers added in their respective phases.

### Kafka topics
- Producer: `order_events`, `trade_events`.
- Consumer: `strategy_signals` (creates intents) — for now wire from
  `_mock-broker` test producer; Phase 6 wires the real producer.

### Tests
- State machine transitions: legal + illegal.
- Idempotency: same key twice → same order.
- Race: two parallel intents on same instrument under lock → one wins,
  other queues / fails fast based on policy.
- Webhook out-of-order events.
- Mock broker scenarios: rejection, partial fill, timeout, unknown,
  duplicate webhook delivery.
- Reconciliation: stale order recovers within one cycle.

### Performance
- p95 intent → broker_acknowledged < 800ms (with mock broker).
- Throughput target: 200 intents/min/user without backpressure.

### Acceptance
- A test scenario script places 50 intents through `_mock-broker`
  with mixed outcomes; the resulting orders + events + trades are
  consistent and reconciled.
- Replay of webhook stream is idempotent.
- Audit trail is complete (every transition has an `order_events` row
  and an `audit_logs` row).

### Output
- PHASE_LOG.md with state diagram, test results, performance.

## Stop after Phase 4 and wait for confirmation.
