# 01 — Business Plan

## 1. Problem
Indian retail investors fall into three uncomfortable buckets:

1. **Buy-and-pray equity holders** — bought tips, holding losers, no
   discipline, no exit plan.
2. **Mutual fund SIP-only** — disciplined but no agency, no transparency
   into how returns are generated.
3. **Active screen-watchers** — emotionally drained, missing trades while
   at work, over-trading on weekends.

What they all want: a way to participate in markets that is *disciplined,
transparent, and doesn't require sitting in front of a screen* — without
giving up custody of their capital and without paying 1%+ to an unregulated
"advisor" on Telegram.

## 2. Solution
A platform where:

- A user links their existing broker account (no fund transfer to us).
- Picks a strategy (recommended via questionnaire, or chosen explicitly).
- Sees the strategy's logic, rules, backtest, drawdown, and risk metrics
  *before* enabling.
- Switches automation on. Trades happen in their broker account with
  pre-trade risk checks.
- Sees portfolio, P&L, and full audit trail in one place.

Everything is reversible: kill switch, pause, manual override.

## 3. Market

### Top-down
- **Demat accounts** in India: ~16 crore (combined NSDL + CDSL, 2025).
  Up from ~3 crore in 2019.
- **Active equity traders** (placed at least one trade in last 12 months,
  per NSE-published data): ~3–4 crore.
- **F&O traders**: ~1 crore. SEBI's October 2024 study found ~91% retail
  F&O traders lose money. This is a giant pain-point and a giant
  product opportunity for *risk-managed* automation.

### Bottom-up TAM/SAM/SOM (illustrative)
| Layer | Definition                                                   | Size (FY27) | Avg ARPU | Revenue pool |
| ----- | ------------------------------------------------------------ | ----------- | -------- | ------------ |
| TAM   | Active equity + F&O traders open to a paid tool              | 4 cr        | ₹3,000   | ₹12,000 cr   |
| SAM   | Smartphone-first urban traders ₹5L+ deployable capital       | 80 lakh     | ₹4,500   | ₹3,600 cr    |
| SOM (Y1)| Acquired through digital + broker partnerships             | 50,000      | ₹3,500   | ₹17.5 cr     |
| SOM (Y3)| With 1 broker partnership and ~3 brokers integrated        | 4,00,000    | ₹4,200   | ₹168 cr      |

These are honest illustrative numbers, not investor-deck spin. Sensitise
in `10-financials.md`.

## 4. Competitive landscape

| Competitor      | Style                            | Strengths                          | Where we win                                      |
| --------------- | -------------------------------- | ---------------------------------- | ------------------------------------------------- |
| Smallcase       | Curated equity baskets           | Brand, scale, broker integrations  | Active strategies, F&O, risk engine, automation   |
| Streak          | Tech traders' rule builder       | Visual builder                     | Risk engine, transparency, audit, beginner UX     |
| Algotest        | Backtesting                      | Quant community                    | Live execution + retail-grade UX + onboarding     |
| Tradetron       | Algo marketplace                 | Multi-broker                       | Reliability, compliance, audit posture            |
| Wright Research | RIA-licensed quant PMS           | Compliance, brand                  | Self-serve at lower price points                  |
| Zerodha Kite GTT| Bracket / GTT orders             | Native broker UX                   | Strategy logic + portfolio + multi-asset          |
| Telegram tipsters | Unregulated "calls"           | Cheap, viral                       | Trust, audit trail, regulator alignment           |

The defensible moat is the combination of:
- **Audit-grade engineering** (order state machine, reconciliation, risk
  engine) — most competitors are weak here.
- **Compliance posture** designed in, not bolted on.
- **UX for beginners** that doesn't dumb down to gambling-style nudges.

## 5. Go-to-market

### Acquisition channels
1. **Content + SEO** — long-form education on algo trading, strategy
   explainers, "why most F&O traders lose", risk-of-leverage simulators.
   Compounding asset; aligned with our trust posture.
2. **Broker partnerships** — Zerodha Marketplace (existing), then
   AngelOne, Dhan, Upstox app integrations. Brokers love anything that
   increases per-account trade volume safely.
3. **Influencer / creator economy** — but only with legitimate finance
   creators (CA / CFA / RIA) under disclosure. Avoid the high-CAC,
   high-churn Telegram crowd.
4. **Referral program** — capped, audit-disclosed, no "guaranteed P&L"
   language. SEBI-aware.
5. **Founder content + research notes** — credible voice; cheap CAC for
   the early advanced-user cohort.

### Funnel
1. Visit → educational content / strategy explorer (no signup needed).
2. Sign up + KYC light (PAN match, DOB, mobile OTP).
3. Risk profile questionnaire → strategy recommendations.
4. Link broker (OAuth via Zerodha Kite Connect).
5. Paper-trade for 7 days (default; user can skip with double consent).
6. Enable automation with capital cap and stop loss.
7. First trade → notification → trust moment.
8. Convert to paid plan once usage thresholds hit (15-day trial, then
   plan).

### Activation metric
"Time-to-first-automated-trade" under 20 minutes for beginners. This is
the single number to optimise for in v1.

## 6. Monetisation
See full model in `10-financials.md`. Plans summary:

| Plan         | Price (monthly) | Key features                                                |
| ------------ | --------------- | ----------------------------------------------------------- |
| Free / Trial | ₹0              | Backtests only, 1 paper-trade strategy, watchlists          |
| Starter      | ₹499            | 1 live strategy, equities only, manual trading, basic risk  |
| Pro          | ₹1,499          | 3 live strategies, equities + index F&O, advanced risk      |
| Quant        | ₹3,999          | Up to 10 strategies, all instruments, custom strategies, API|
| Enterprise (B2B2C / family office) | Custom | Multi-account, white-label, on-prem option   |

Optional add-ons: custom strategy slot ₹999/strategy/month; data export;
priority support.

We will avoid performance fees in tech-only posture; only enable them
under RIA registration.

## 7. Operating model

### Year 1 team (lean)
- 1× Founder / CEO (you)
- 1× Founding eng (full-stack TS + infra) — hire by month 2
- 1× Founding quant (Python, market microstructure) — hire by month 4
- 1× Designer (PT contract → FT month 6)
- 1× Compliance lead (PT consultant → FT month 9, must be ex-RIA / SEBI)
- 1× Customer success (month 6+)
- 1× Marketer / content (month 4+)

Total Y1 burn estimate (Bangalore / Mumbai based, conservative): ₹2.5–3.5
crore. Detailed in `10-financials.md`.

### Year 2 team
Add 2 backend, 1 mobile (RN), 1 SRE, 1 quant, 1 sales (B2B), 1 lawyer
(in-house once revenue ≥ ₹5 cr ARR).

## 8. Capital plan
- **Pre-seed (now → 6 months)**: ₹2.5 cr — get to v1 live with 1k paid users.
- **Seed (12–15 months in)**: ₹15–25 cr — broker partnerships, RA/RIA
  registration, marketing scale-up.
- **Series A (24–30 months)**: ₹100–150 cr — multi-broker, mobile, B2B
  white-label, multi-asset.

Use of funds in `10-financials.md`.

## 9. Risks (with mitigations)
| Risk                                          | Likelihood | Impact | Mitigation                                                      |
| --------------------------------------------- | ---------- | ------ | --------------------------------------------------------------- |
| SEBI bans/limits retail algo                  | Med        | High   | Three-posture design; data and consent compatible with RIA path |
| Broker pulls Kite Connect access              | Low        | High   | Multi-broker adapter in Phase 5; AngelOne next                  |
| Strategy losses cause refund / litigation     | Med        | Med    | No fund custody; clear disclaimers; daily loss cap; audit logs  |
| Engineering bug causes runaway orders         | Low        | Critical | Idempotency, rate limits, kill switch, max-orders/day per user|
| Account takeover                              | Low        | High   | MFA, device binding, anomaly detection, no withdrawal capability|
| Fundraising market freeze                     | Med        | Med    | Default-alive plan with subscription revenue covering eng costs |

## 10. Exit / outcome scenarios
- Strategic acquisition by a broker (Zerodha, AngelOne, ICICI, HDFC) for
  retail algo capability — most likely outcome 24–48 months in.
- Acquisition by a global fintech entering India (Robinhood, Interactive
  Brokers regional play).
- Independent path: ₹500cr+ ARR fintech with multi-asset and B2B suite,
  IPO 5–7 year horizon. Less likely but viable.
