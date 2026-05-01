# Phase 6 — Strategy engine (Python)

Build `python-services/strategy-engine` to schedule and run strategies,
emit signals to OMS, and provide a clean plugin pattern for new
strategies.

> Read `docs/08-strategy-catalog.md` end-to-end. Implement the **first
> three** strategies fully (Momentum Rotation, Low-Vol Quality,
> Bollinger Mean Reversion). The other strategies in the catalog are
> stubbed for Phase 7+.

## Deliverables

### Application shape
- FastAPI app exposing health + admin endpoints.
- Worker pool consuming Kafka topics:
  - in: `market_ticks`, `strategy_deployments_changed` (control plane)
  - out: `strategy_signals` → consumed by order-service
- APScheduler (or RQ + cron) for scheduled strategies (daily, weekly).

### Strategy framework
A `Strategy` base class:

```python
class Strategy(ABC):
    name: ClassVar[str]
    version: ClassVar[str]
    asset_class: ClassVar[Literal["EQUITY", "FNO_INDEX", "FNO_STOCK"]]
    timeframe: ClassVar[str]
    risk_budget: ClassVar[RiskBudget]
    min_capital_inr: ClassVar[int]

    @abstractmethod
    def universe(self, dt: datetime) -> list[Instrument]: ...
    @abstractmethod
    def signals(self, dt: datetime) -> list[Signal]: ...
    def on_tick(self, tick: Tick) -> list[Signal]: return []
```

A `Signal` class:
- `Signal.target_weight(instrument, weight)`
- `Signal.market_buy(instrument, qty, sl?, tp?)`
- `Signal.market_sell(...)`
- `Signal.limit_buy(...)`
- `Signal.limit_sell(...)`
- `Signal.exit(instrument)`

### Strategy lifecycle
- `strategy_deployments` table (Phase 6 adds it):
  - on insert → engine picks up via Kafka control event.
  - status changes (running/paused/stopped) handled.
- For each running deployment, the engine schedules invocations per
  the strategy's timeframe.

### Three strategies fully implemented
1. **NIFTY 50 momentum rotation** — monthly rebalance.
2. **Low-vol quality** — quarterly rebalance.
3. **Bollinger intraday mean reversion** — intraday on Nifty 50 stocks.

Each:
- Reads market data from a `MarketDataSource` interface (live ticks
  from broker, historical bars from a stub local Parquet store).
- Computes signals.
- Calls risk-service pre-check (HTTP) for the *resulting orders* for
  early termination if the deployment as a whole would be blocked.
- Emits `strategy_signals` events with idempotency keys derived from
  `(deployment_id, instrument, action, dt_bucket)`.

### Risk integration
- Engine never sends an order directly to OMS; it sends *signals*.
- OMS converts signals to order intents and runs risk per-intent.
- Engine respects strategy-level pauses (via control events).

### Determinism
- Pure-function `signals(dt)` given the same data → same output.
- Random seed where strategies use sampling.
- Wall clock injected through a `Clock` abstraction (for tests).

### Tests
- Unit tests per strategy with fixture data.
- Backtest parity test: same strategy run on same data via engine and
  via backtester (Phase 7) yields identical signals at the same
  timestamps. (Phase 6 stubs the parity check; Phase 7 enforces.)
- Worker test: control event → start strategy → verify signals
  emitted to Kafka.

### Migrations
Add `strategies`, `strategy_versions`, `strategy_deployments`. Seed the
three implemented strategies and one version each.

### Acceptance
- An admin can deploy a strategy; the engine starts emitting signals;
  OMS receives them and creates intents; mock or live broker fills
  them; the cycle is observable in logs and the risk dashboard.

### Output
- PHASE_LOG.md with framework summary, strategies shipped, and parity
  test plan.

## Stop after Phase 6 and wait for confirmation.
