# 08 — Strategy Catalog (v1)

## Design principles
1. **Transparent** — every strategy must have a one-paragraph plain-English
   description, a clearly stated rule set, and a disclosed parameter range.
2. **Reproducible** — backtest logic and live logic share code modules. No
   "look-ahead bias" in any signal.
3. **Risk-first** — every strategy has stop-loss, max-position, and daily
   loss caps as defaults the user can tighten but not loosen beyond a
   floor.
4. **Capital-aware** — strategies must declare minimum capital to
   participate (e.g., F&O strategies need lot-size capital).
5. **Versioned** — every strategy version is stored as code+config; a
   running deployment is pinned to a version.

## Strategy classes for v1

### A. Equities — long-only, low-frequency
1. **Nifty 50 momentum rotation** (monthly)
   - Hold top-N stocks by 12-month total return, skip last month.
   - Rebalance monthly (1st Tuesday).
   - N = 5 (Beginner), 10 (Pro).
   - Risk: max 25% per name, sector cap 35%, stop -8% per name.
   - Min capital: ₹50,000.
2. **Low-volatility quality** (quarterly)
   - Universe: Nifty 100. Score = (ROCE rank + earnings stability rank −
     trailing volatility rank). Hold top 15.
   - Rebalance quarterly.
   - Suitable for Conservative/Moderate beginners.
3. **Smart-beta dividend yield** (quarterly)
   - Universe: Nifty 200. Yield > X%, payout ratio < Y, no dividend
     cuts in 3y. Hold top 20 by composite.
   - Income-tilt for Conservative beginners.

### B. Equities — long/short, mid-frequency
4. **Pair trading on cointegrated pairs** (daily)
   - Universe: Nifty F&O list. Run cointegration test daily on rolling 6-mo
     window. Z-score entry > 2, exit < 0.5; stop on > 3 standard
     deviations within 5 sessions.
   - F&O account required for short leg.
   - Pro tier and above.
5. **Mean reversion intraday on Nifty 50 stocks** (intraday)
   - 1-minute bars. Buy at -2σ Bollinger band, exit at midline or +1σ; max
     holding 20 minutes.
   - Square off by 15:10 IST.
   - Quant tier; F&O optional for hedging.

### C. Index F&O — defined-risk
6. **Nifty Iron Condor (weekly)**
   - Sell 16-delta call, sell 16-delta put on weekly expiry; buy 5-delta
     wings.
   - Adjust if breach of short strike: roll untested side or close.
   - Max loss = wing width × lot − net premium.
   - Pro / Quant.
7. **Bank Nifty short-strangle with adjustments (weekly)**
   - Sell 1-delta-equivalent OTM call+put.
   - Adjust at ±0.5σ moves.
   - Higher risk; advanced consent required.
   - Quant only.
8. **Nifty long-volatility breakout (intraday)**
   - On opening 15-min range break with volume confirmation, buy ATM
     straddle; exit on 1.5× target or 0.7× stop or 14:30 IST.
   - Quant tier, F&O.

### D. Stock F&O
9. **Beta-rotation futures** (weekly)
   - Long top-3 beta stocks vs Nifty (rolling), short bottom-3.
   - Rebalance weekly.
   - Capital intensive (lot sizes); Pro+.
10. **Earnings-event volatility** (event-based)
    - On stocks with weekly options, structured straddles 2 days before
      earnings; close T+1.
    - Quant tier; consent dialog explicitly mentions binary outcomes.

## Reference: Udemy course alignment
The course you cited (Algorithmic Trading with Python and ML) covers
moving-average crossovers, momentum, mean reversion, pairs trading, and
some ML-based prediction. We map and *upgrade* those for this product:

| Course theme                  | Our v1 strategy                        | Notes                          |
| ----------------------------- | -------------------------------------- | ------------------------------ |
| Momentum                      | #1 Nifty 50 momentum rotation          | Monthly, with sector caps      |
| Mean reversion                | #5 Bollinger intraday mean reversion   | Risk-capped, intraday only     |
| Pairs / cointegration         | #4 Pair trading                        | Quant tier                     |
| ML predictions                | (Phase 2) — explainable models only    | Black-box ML deferred          |
| Backtesting / portfolio       | covered in `07` backtester             | Production parity required     |

## Code-level structure (Python strategy engine)

```python
# python-services/strategy-engine/strategies/momentum_rotation.py
from arthlogic.engine import Strategy, RiskBudget, Signal

class Nifty50MomentumRotation(Strategy):
    name = "nifty50_momentum_rotation"
    version = "1.0.0"
    asset_class = "EQUITY"
    timeframe = "1d"
    risk_budget = RiskBudget(
        max_position_weight=0.25,
        sector_cap=0.35,
        per_name_stop_pct=0.08,
        daily_loss_cap_pct=0.02,
    )
    min_capital_inr = 50_000

    def universe(self, dt):
        return self.data.constituents("NIFTY50", as_of=dt)

    def signals(self, dt) -> list[Signal]:
        ranks = self.data.ranked(
            self.universe(dt),
            score=lambda s: s.total_return(months=12, skip_last=1)
        )
        top_n = ranks[: self.params.top_n]
        weights = self.equal_weight(top_n)
        return [Signal.target_weight(s, w) for s, w in weights]
```

The engine is responsible for:
- Calling `risk-service` before any order intent.
- Translating `Signal.target_weight` into rebalance orders.
- Emitting `strategy_signals` Kafka events for OMS to pick up.

## Strategy approval & versioning policy
- Every strategy version goes through:
  1. Code review (2 eyes).
  2. Backtest with 5-year window.
  3. Paper-trade in staging for ≥ 5 trading days.
  4. Sign-off by the (eventual) compliance officer.
- Versions are stored in `strategy_versions` table with the immutable
  Git SHA + parameters.
- A user's deployment is pinned to a version. Upgrading requires explicit
  consent.

## What's *not* allowed in v1
- Strategies that need leverage > 5×.
- Strategies that hold overnight positions in F&O without explicit hedge.
- Strategies that use signals from social media / unverified sources.
- Black-box ML where the user can't see top-3 features driving today's signal.
