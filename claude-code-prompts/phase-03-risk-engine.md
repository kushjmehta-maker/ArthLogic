# Phase 3 — Risk engine

> Read `docs/06-security-risk.md` Part 2 (the full risk-engine spec)
> before starting. This is the **mission-critical** service. No
> shortcuts.

Build `risk-service` as a hard, fast, deterministic safety layer that
sits before every order. Failures must be **fail-closed**.

## Deliverables

### Service shape
- Fastify HTTP API + Kafka consumer.
- Two interfaces:
  - **Sync**: `POST /risk/evaluate` — returns PASS/BLOCK/WARN with
    reasons. Called by order-service.
  - **Async**: consumer of `order_events`, `trade_events`,
    `broker_health` topics for live monitoring rules.
- Stateless service; all state in Postgres (limits) + Redis (cache).

### Migrations
Add `risk_limits`, `risk_events`, `kill_switch_state` per
`docs/04-data-model.md`. Seed default global limits.

### Rule engine

#### Architecture
- A `RiskRule` interface with `key`, `evaluate(ctx) → outcome`,
  `version`.
- Rule registry loaded at boot.
- Deterministic evaluation order; first BLOCK short-circuits.
- A `RuleContext` provides typed access to:
  - the order intent
  - market snapshot (ltp, bid/ask, last close)
  - user limits (resolved hierarchy: deployment → strategy → user → global)
  - portfolio state (positions, margins)
  - clock + exchange calendar

#### Rules to implement (exhaustive list)
Pre-trade hard checks:
1. `kill_switch.global`
2. `kill_switch.user`
3. `margin_sufficiency`
4. `max_capital_per_trade`
5. `max_open_positions`
6. `duplicate_order_guard` (Redis sliding window)
7. `exchange_timing_guard`
8. `leverage_guard`
9. `exposure_concentration_limit`
10. `lot_tick_guard`
11. `circuit_band_guard` (entries blocked when in upper/lower)
12. `symbol_allow_list` (per strategy)

Strategy-level:
13. `strategy_max_drawdown`
14. `strategy_daily_loss_limit`
15. `strategy_consecutive_loss_guard`
16. `strategy_trade_frequency_throttle`

Account-level:
17. `account_drawdown_guard`

Live monitor (async, every minute):
18. `mtm_shock_monitor` (emits alert and optionally pauses)
19. `broker_health_monitor`
20. `auto_pause_resume_orchestrator`

Each rule has its own file in `src/rules/`, its own unit tests, and
declares the limit keys it reads.

### Limits hierarchy resolver
- Reads `risk_limits` table by scope; merges with priority
  global → user → strategy → deployment.
- Caches resolved limits per (deployment_id, rule_key) in Redis with
  short TTL (60s); explicit invalidation on limit change events.

### Kill switch
- API: `POST /risk/kill-switch/engage` (admin or user own scope).
- API: `POST /risk/kill-switch/disengage` (with audit reason).
- Global engage requires 4-eyes (two admin headers).
- Engaged state cached in Redis with 5s TTL fallback to DB.
- Engagement triggers a `risk_events` row + `audit_logs` row + Kafka
  `risk_events` event.

### Performance
- p99 evaluate < 50ms in local with margins cached.
- Load test in CI: 200 RPS sustained without P99 regression.

### Failure handling
- DB down → BLOCK with reason `risk_engine_unavailable`.
- Margin lookup timeout → BLOCK.
- Rule throws → log + BLOCK + alert.

### Tests
- Unit per rule covering pass, block, warn, edge.
- Combinator tests: invariants like "no order passes when global kill
  is engaged", "no entries pass when daily loss exceeded", "lot
  guard always BLOCK on non-multiples".
- Property tests on outcome immutability.
- Replay test harness: replays a JSON file of past intents through
  current rule set; verify outcomes match expected.

### Acceptance
- Fully working `POST /risk/evaluate` callable by other services.
- All 20 rules implemented and tested.
- Kill switch demonstrably engages and blocks within 1s.
- Risk dashboard data endpoint (`GET /risk/dashboard/summary`) for
  admin consumption (used in Phase 10).
- Coverage ≥ 95%.

### Output
- PHASE_LOG.md entry with rule list, defaults, performance numbers.

## Stop after Phase 3 and wait for confirmation.
