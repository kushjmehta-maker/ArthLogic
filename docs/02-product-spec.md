# 02 — Product Specification

## Modes
The platform has three coexisting modes per user. Mode is a UI / capability
toggle, not a separate account.

### A. Beginner mode (default at signup)
> "Tell me what you want. We'll pick a strategy."

1. Goal questionnaire:
   - Goal type: *Wealth growth / Steady income / Tax-saving / Short-term*
   - Time horizon: *< 1y / 1–3y / 3–7y / 7y+*
   - Risk tolerance: *Conservative / Moderate / Aggressive* (5 questions
     mapped to a numeric score, 0–100)
   - Capital deployable: amount in ₹
   - Active time per week: *< 30 min / 30 min – 2 hr / 2 hr+*
2. **Strategy recommendation**: 1 primary + 2 alternatives (transparent
   match score with explanation: "matched on horizon, risk, capital").
3. Strategy detail page:
   - One-line plain-English logic
   - Risk metrics (max DD, daily-loss cap, sharpe, win rate) with
     definitions on hover
   - Backtest equity curve + 3 worst months
   - Required capital + cash buffer
   - Brokerage and tax cost estimate
4. Connect broker (OAuth Zerodha; v2 broker picker).
5. **Paper-trade default**: 7 days, can be skipped with double consent.
6. Enable automation:
   - Capital cap (must be ≤ available margin)
   - Stop loss + max gain caps
   - Auto-pause rules (e.g., daily loss > X%)
7. Trade notifications + daily digest email.

### B. Advanced mode
Reachable from header "Switch to Advanced". Adds:
- Strategy explorer with filters (asset, frequency, holding period,
  drawdown cap)
- Backtest runner with custom date ranges and parameters
- Custom strategy slot (Pro/Quant) — user provides parameter overrides
  on a base template; full code authoring is post-v1
- Multi-strategy concurrent deployment with capital allocation per
  strategy
- API access (Quant tier)
- Manual trade tickets

### C. Manual trading
- Standard equity buy/sell ticket
- Index F&O option chain + payoff diagram
- F&O bracket and cover orders
- Routes through the same OMS so risk engine still runs
- Audit trail identical to algo trades

## Onboarding flow

```
Sign up (email/phone OTP)
      │
      ▼
Verify PAN (Karza/Signzy KRA-KYC API)
      │
      ▼
Risk profile questionnaire
      │
      ├── If Conservative + new to markets ─→ recommend mutual-fund-like
      │                                       baskets only (Phase 2 product)
      │
      ▼
Beginner mode home
      │
      ▼
Connect broker (Zerodha OAuth)
      │
      ▼
Choose / accept recommended strategy
      │
      ▼
Paper trade (7d default)
      │
      ▼
Enable automation
```

## Information architecture (web)

```
/                       → marketing / strategy explorer (no auth)
/auth/(login|signup|reset)
/onboarding/(profile|broker|strategy|paper-trade)
/dashboard              → portfolio + active strategies + alerts
/strategies             → marketplace
/strategies/:id         → detail + backtest + risk
/strategies/:id/deploy  → deploy wizard
/portfolio              → positions, holdings, P&L attribution
/orders                 → orders + trades
/orders/:id             → order audit detail (state + events)
/manual                 → manual trading ticket
/billing                → plan + invoices + payment methods
/account                → profile, KYC, broker accounts, devices, MFA
/admin (gated)          → admin / compliance console
```

## Component list (UI)
Built with shadcn/ui + Tailwind. Components called out so the dev team
doesn't reinvent:

- `<StrategyCard>` (lite + detailed variants)
- `<RiskMetricGrid>` (max DD, sharpe, win rate, avg trade, etc.)
- `<EquityCurveChart>` (recharts)
- `<DrawdownChart>`
- `<PayoffDiagram>` (F&O)
- `<OrderTicketEquity>` / `<OrderTicketFNO>`
- `<KillSwitchBanner>` (banner across app whenever kill switch is engaged)
- `<TrustStrip>` (compliance disclosures, registration #, disclaimer)
- `<ConsentDialog>` (re-used for risk acceptance, RIA consent, etc.)
- `<LiveOrderTimeline>` (state machine visualisation)

## Specific UX rules (mandatory)

1. **Strategy page must show, above the fold**: name, one-line logic,
   max historical drawdown, average loss month, *and* the disclaimer
   line. No exception.
2. **Enable-automation button** is always preceded by a 2-step consent
   dialog showing capital, stop loss, and a sentence the user must
   read aloud (literally, the dialog says "Read this and tap I
   understand"). Friction by design.
3. **Kill switch** is in the user menu *and* on every order/strategy
   page. Single tap → all open positions get a market-flatten request
   (configurable) and all strategies pause. Recovery requires explicit
   resume per strategy.
4. **Failure transparency**: any order that ends in REJECTED, FAILED,
   or UNKNOWN_AT_BROKER must surface a human-readable reason and a
   "What does this mean?" link.
5. **No hype**. No green flame emojis on profitable streaks. No "you're
   in the top 1%" gamification. We're a finance app.

## Notifications
Default set per user (toggleable):
- Trade placed / filled / rejected
- Risk breach (any rule firing)
- Daily P&L digest (07:30 IST end-of-day)
- Strategy paused (auto or manual)
- Margin warning (≤ 20% of required)
- Subscription / billing events

Channels: in-app, email, SMS for critical only (rejected, kill-switch
fired, margin call). Push notifications added in mobile phase.

## Telemetry events (for analytics & retention)
- `signup_completed`
- `kyc_completed`
- `risk_profile_completed`
- `strategy_recommended`
- `strategy_viewed`
- `broker_linked`
- `paper_trade_started` / `_finished`
- `automation_enabled` / `_disabled`
- `first_automated_trade`
- `kill_switch_fired`
- `subscription_started` / `_cancelled`

These map cleanly to the funnel in `01-business-plan.md`.

## Accessibility
- WCAG 2.1 AA for web. Keyboard nav, screen reader labels, contrast.
- Hindi + English at launch (i18n scaffolded; copy translations in
  later phase). Tamil, Telugu, Marathi pre-IPO.

## Performance budget
- LCP < 2.5s on 3G
- TTI < 4s
- Order ticket roundtrip < 800ms p95 from button-press to OMS_ACCEPTED
- Real-time tick to UI: < 500ms p95

These map to backend SLOs in `12-deployment-devops.md`.
