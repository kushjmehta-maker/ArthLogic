# Phase 5 — Broker integration (Zerodha first)

Build `broker-service` and the first real adapter for Zerodha Kite
Connect. Replace `_mock-broker` calls with the live adapter while
keeping mock available for tests.

> Read `docs/07-broker-integration.md` end-to-end before starting.

## Deliverables

### Adapter package
- `libs/broker-adapter` — interfaces, types, error classes, contracts.
  Move shared types here from Phase 1 stubs.
- All brokers implement `BrokerAdapter`. Capabilities discoverable.

### Zerodha adapter
- `services/broker-service/src/adapters/zerodha.ts`.
- OAuth flow:
  - `GET /broker/zerodha/oauth/start` — returns redirect URL with state.
  - `GET /broker/zerodha/oauth/callback` — exchanges request_token for
    access_token; stores in `broker_tokens` (KMS-encrypted).
- Daily relogin reminder: a worker emits `user_notifications` event at
  6:30 AM IST for users with expired tokens.
- Order operations: place / modify / cancel / get.
- Account: margins, positions, holdings, orderbook.
- Market data: WebSocket subscription manager; tick fanout to Kafka
  `market_ticks` topic.
- Rate limiting: token bucket per user (10/sec, 200/min); global
  ceiling.
- Circuit breaker per broker per env (use `opossum`); half-open after
  30s.
- Error mapping to normalized `BrokerErrors`.

### Migrations
Add `brokers`, `broker_accounts`, `broker_tokens`, `instruments`.

Seed `brokers` with Zerodha row. Seed jobs:
- Daily 8:30 IST: fetch instruments dump, upsert `instruments` table.
- Track segment-wise lot/tick changes.

### Public API (broker-service)
- `GET /broker/list` — supported brokers + capabilities.
- `GET /broker/accounts` — user's linked accounts.
- `DELETE /broker/accounts/:id` — revoke.
- `GET /broker/accounts/:id/margins`
- `GET /broker/accounts/:id/positions`
- `GET /broker/accounts/:id/holdings`

### Internal API (called by order-service)
- `POST /broker/orders/place`
- `POST /broker/orders/cancel`
- `POST /broker/orders/modify`
- `GET /broker/orders/:brokerOrderId`

### Webhooks
- `POST /webhooks/zerodha/orders` — Zerodha postback. Verify HMAC.
- Forward to order-service via Kafka (`broker_postbacks` topic) or
  direct HTTP (decide; default: Kafka for replayability).

### Token management
- Encryption at rest with KMS / libsodium (libsodium for local).
- Tokens never logged; access via `BrokerTokenRepository` only.
- Auto-refresh attempt on each call; on AUTH_EXPIRED → mark account
  expired and notify user.

### Tests
- Use recorded HTTP fixtures (`nock`) for Zerodha endpoints.
- Mock WebSocket server for tick subscription tests.
- Integration test: full order placed via OMS → broker-service →
  postback → order-service updates state.
- Token refresh failure path.
- Rate limit + circuit breaker behavior.

### Acceptance
- A user can OAuth-link a Zerodha account in staging and see margins
  and holdings populated.
- An order placed through OMS reaches broker (sandbox) and the
  postback updates the order state.
- Daily relogin reminder fires for expired tokens.

### Output
- PHASE_LOG.md with the adapter diagram, capability matrix, and
  fixtures recorded for tests.

## Stop after Phase 5 and wait for confirmation.
