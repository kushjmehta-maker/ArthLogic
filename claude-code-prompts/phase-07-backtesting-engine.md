# Phase 7 — Backtesting engine

Build `python-services/backtesting-engine` to run historical
simulations of strategies with realistic cost/slippage models. Reuse
strategy code from Phase 6 to ensure backtest/live parity.

## Deliverables

### Architecture
- FastAPI service for job submission + status.
- Job queue: Redis-backed RQ or Celery. Workers run the simulation.
- Reports stored in MinIO/S3 (`arthlogic-reports` bucket).
- Result metadata in Postgres (`backtest_runs` table).

### Backtest semantics
- Vectorised pandas/numpy simulation when possible.
- Otherwise event-driven loop using the same `Strategy.signals(dt)`
  contract from Phase 6.
- Simulator iterates over a date/time range with configurable bar
  size (1d, 1m).
- For each iteration:
  1. Snapshot universe + market data.
  2. Call `strategy.signals(dt)`.
  3. Convert signals → simulated order fills with slippage and
     brokerage applied.
  4. Update simulated positions + cash + equity curve.
- Slippage model: configurable; default 1 tick + 0.02% of notional.
- Brokerage model: Zerodha discount-broker schedule baked in
  (intraday, delivery, F&O).
- Taxes: STT, GST, SEBI, exchange transaction, stamp duty applied at
  trade level.

### Metrics produced
- CAGR, Sharpe (risk-free 6%/y), Sortino, Calmar.
- Max drawdown + duration.
- Average trade P&L, win rate, payoff ratio.
- Daily / monthly P&L distributions.
- Equity curve (daily).
- Trade ledger.

### Report format
JSON schema:
```
{
  "run_id": "...",
  "strategy_id": "...",
  "strategy_version": "1.0.0",
  "params": {...},
  "period": {"from": "...", "to": "..."},
  "metrics": {...},
  "equity_curve": [{"dt": "...", "equity": ...}],
  "drawdowns": [{"start": "...", "end": "...", "depth_pct": ...}],
  "trades": [{...}],
  "warnings": [...]
}
```
Stored as JSON + a CSV trade ledger + a PNG equity curve in S3.

### API
- `POST /backtests` — `{ strategyId, version, params, from, to }`
- `GET /backtests/:runId` — status + summary
- `GET /backtests/:runId/report` — pre-signed URL to JSON
- `GET /backtests` — list with filters

### Parity with live engine
- Strategy code is imported from `strategy-engine` package; not
  duplicated.
- A CI test takes 3 fixture strategies and asserts identical signal
  sequences from both engines on the same data.

### Tests
- Slippage / brokerage / taxes math correctness.
- Metric calculations against known fixtures (e.g., synthetic equity
  curve with known Sharpe).
- Two-month-long backtest snapshot test (deterministic).

### Acceptance
- A user can run a backtest of any of the three implemented
  strategies via API; receive a stable report; download via S3 link.
- Metrics computed match independent Python notebook computation.
- Backtest run for 5 years on Momentum Rotation completes in < 60s on
  a single worker.

### Output
- PHASE_LOG.md with engine architecture, metric definitions, and a
  link to a sample report.

## Stop after Phase 7 and wait for confirmation.
