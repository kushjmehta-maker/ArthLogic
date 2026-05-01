# 00 — Executive Summary

## What we are building
A SEBI-aware algorithmic trading platform for Indian retail users. Two front
doors:

1. **Beginner / "set and forget"** — answer a goals + risk questionnaire,
   get a recommended algorithmic strategy, link your broker, switch
   automation on. The platform places trades on your behalf inside your
   broker account, with strict pre-trade risk checks, stop loss, max loss,
   and kill switch.
2. **Advanced** — pick from a marketplace of transparent strategies with
   live and backtested performance, risk metrics, drawdowns; deploy with
   custom capital allocation, schedules, and risk limits. Manual trading
   through the same broker-linked portal is also supported.

Funds always remain in the user's broker / demat account. The platform
itself never custodies money. This is the core trust unlock.

## Why now
- 16+ crore demat accounts in India (NSDL+CDSL combined as of 2025), up ~5×
  from 2020 — a structural shift in retail participation.
- Algo participation in equity cash market is dominated by institutional
  flow; retail algo penetration is <5% by most estimates and growing.
- SEBI's 2025 retail algo framework gave brokers and platforms a clearer
  (if conservative) path to onboarding retail algos with broker
  registration of strategies and audit trails.
- Smallcase and similar "passive" rule-based products have proven retail
  appetite for transparent, automatable, broker-linked products.
- Cloud, OSS quant tooling, and broker API maturity mean a small founding
  team can ship a credible product in 6–9 months.

## Who it's for
- **Busy professionals** (25–45, ₹15L+ income): want market exposure
  without research burden. Primary monetisation segment.
- **Semi-active retail traders**: want to automate parts of their
  workflow, cut emotional trades, and codify their own rules.
- **Advanced users / quants**: want a transparent, well-instrumented
  execution layer; willing to pay for backtest infra and low-latency
  routing.

## How it makes money (configurable per user)
- **Subscription tiers** (Starter / Pro / Quant) with monthly/annual
  pricing — recurring, predictable.
- **Per-strategy AUC fee** (assets under control on the platform) — bps
  per month, only on capital actively deployed via automation.
- **Per-trade execution fee** (only where SEBI posture allows) — flat or
  bps cap.
- **Performance fee on advanced strategies** (only under RIA posture, with
  high-water-mark; explicitly off in tech-only posture).
- **Marketplace revenue share** with third-party strategy authors
  (post-launch).
See `10-financials.md` for the full model.

## Why us / why now is hard to do
- Indian compliance (SEBI, exchange, KRA-KYC) is the moat. A
  founding team that designs for audit, consent, and idempotency from day
  one will outrun anyone retrofitting these.
- Two-sided trust problem (users + regulators + brokers) is solved by
  radical transparency: every order, risk decision, and strategy version
  is captured immutably.
- Engineering muscle: order state machines, broker reconciliation, risk
  rule engines are not easy to ship "well". Most existing tools (TradingView
  alerts, Streak, Algotest, Tradetron) under-invest in the
  reliability/audit layer.

## What is in scope for v1 (first 6 months)
- Web app first (responsive). Native mobile in Phase 12.
- Equities cash + Index F&O + Stock F&O.
- Single broker: Zerodha Kite Connect. Adapter pattern designed for
  AngelOne, Upstox, Dhan, IIFL, Fyers next.
- 6–10 transparent baseline strategies (see `08-strategy-catalog.md`).
- Beginner mode goal questionnaire → strategy recommendation engine.
- Backtester with brokerage and slippage models.
- Subscription billing (Razorpay).

## What is explicitly NOT in scope for v1
- Custody of user funds.
- Currency / commodity / cross-listed / international markets.
- HFT or co-located execution.
- Black-box ML models with no explainability.
- Performance fees (until RIA posture is confirmed).
- Lending, margin funding, or any credit product.

## North-star metrics
- **Active automation accounts** (broker-linked + at least one strategy
  enabled in last 30 days) — the trust + activation funnel converged.
- **Median monthly net P&L per active user** — strategies actually work
  for users, after fees and slippage.
- **Order success rate / reconciliation lag** — the engineering ship
  quality metric.
- **NPS at 30/90 days** — does it actually feel trustworthy.

## Big risks and mitigations
| Risk                              | Mitigation                                                                 |
| --------------------------------- | -------------------------------------------------------------------------- |
| SEBI tightens retail algo rules   | All-three-posture architecture; configurable disclosures and consent flows |
| Broker API outage during volatility | Kill switch, position-flatten policy, disclosed SLA, multi-broker roadmap |
| Strategy losses → user trust drop | Transparent risk metrics up-front, conservative defaults, daily loss caps  |
| Reconciliation drift              | Order state machine + event sourcing + nightly broker reconciliation jobs  |
| Fraud / account takeover          | Hardware-key MFA option, device binding, withdrawal-not-supported (no fund custody) |
| Founder/eng key-man risk          | Fully documented in this repo so any contributor can pick up               |

## What success looks like at year 1
- 5–10k active automation accounts (broker linked + at least 1 active
  strategy).
- ₹150–300 cr cumulative deployed-via-automation capital across users.
- Subscription ARR of ₹3–8 crore.
- Zero unresolved order reconciliation incidents per month.
- Clean compliance audit (RA or RIA, depending on posture chosen).

See `11-roadmap.md` for the phase plan that gets us there.
