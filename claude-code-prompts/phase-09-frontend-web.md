# Phase 9 — Web Frontend (Next.js)

Build the consumer-facing web app at `frontend/web`. This is where the
trust story lives. Production-quality UI, not a prototype.

> Read `docs/02-product-spec.md` end-to-end. Visual identity defaults
> in `docs/09-brand-naming.md`.

## Tech
- Next.js 14 (app router) + TypeScript strict.
- Tailwind CSS + shadcn/ui (Radix primitives).
- React Query (Tanstack) for data fetching.
- Recharts for charts; lightweight-charts later if perf needed.
- Zod for form validation, react-hook-form.
- next-auth or our own JWT handling — go with our own to control
  the refresh flow.
- next-intl for i18n (EN + HI scaffolded; HI strings later).
- Sentry for errors.

## Routing (per `docs/02-product-spec.md`)
```
/                       — marketing + strategy explorer (public)
/auth/(login|signup|reset|verify)
/onboarding/(profile|broker|strategy|paper-trade)
/dashboard
/strategies
/strategies/:id
/strategies/:id/deploy
/portfolio
/orders
/orders/:id
/manual
/billing
/account
/admin/*
```

## Pages (must implement)

### Marketing / public
- `/` — value prop, three modes, trust strip, footer with disclosures.
- `/strategies` — public read-only strategy explorer with filters.
- `/strategies/:id` — strategy detail with logic, risk, backtest
  preview (mocked for unauthenticated users).
- `/about`, `/legal/privacy`, `/legal/terms`, `/legal/disclosures`,
  `/legal/aml`.

### Auth
- `/auth/signup` (email + phone, password, MFA setup).
- `/auth/login` (with MFA challenge).
- `/auth/reset` flows.

### Onboarding (linear stepper)
1. Profile (name, DOB, state, language).
2. Risk profile questionnaire (5 questions; live score preview).
3. Connect broker (Zerodha OAuth).
4. Strategy recommendation + paper-trade toggle.
5. Confirm.

### Dashboard
- Cards: equity, today's P&L, open positions, active strategies.
- Live order feed (last 10 with state badges).
- Active strategies list with status pill + pause/kill buttons.
- "Trust strip" banner with kill switch button always visible.

### Strategy detail + deploy wizard
- Detail page: above the fold = name + one-line logic + max DD +
  disclaimer.
- Tabs: Overview, Logic, Risk, Backtest, Reviews (later).
- Deploy wizard: capital → stop loss → max gain → consent dialog
  with read-aloud line → enable.

### Portfolio
- Net equity chart (timeframe toggle).
- Positions table (sortable, filterable).
- Holdings table.
- P&L attribution by strategy (stacked bar / donut).
- Statements export (CSV / PDF).

### Orders
- List with filters (status, side, strategy, date range).
- Detail page = full state machine timeline (`<LiveOrderTimeline>`)
  + trades + audit log + "What does this status mean?" link.

### Manual trading
- Equity ticket (buy/sell, qty, MIS/CNC, market/limit/SL).
- F&O ticket with option chain and payoff diagram.
- Both route through OMS — same risk path as algos.

### Billing
- Plan grid, current plan card, change plan, payment methods,
  invoices list with PDF link.

### Account
- Profile, KYC, broker accounts, devices, MFA, preferences,
  notifications.

## Design rules
- WCAG 2.1 AA. Keyboard nav. Focus rings. Reduced-motion respected.
- Mobile-responsive from day one even though we target desktop first.
- No gamification, streaks, confetti. No emoji-fireworks on profit.
- Disclaimer line on every strategy / trade surface — never below the
  fold.

## State management
- React Query for server state.
- Zustand for ephemeral UI state (kill switch banner, toasts).
- WebSocket connection to api-gateway for live updates (orders,
  ticks, alerts).

## Auth flow
- Login → store access in memory; refresh in HttpOnly cookie.
- Auto-refresh via interceptor on 401.
- Device fingerprint via `@fingerprintjs/fingerprintjs` (open-source
  v3) sent as `x-device-id`.

## Tests
- Component tests with Vitest + Testing Library.
- E2E with Playwright covering signup → onboarding → strategy
  deploy → first trade displayed.
- Visual regression with Chromatic (optional).

## Performance
- LCP ≤ 2.5s on 3G.
- TTI ≤ 4s.
- Code-splitting per route.
- Use Next image + RSC for marketing pages.

## Acceptance
- All routes render; tests pass; Lighthouse > 90 on key pages;
  end-to-end Playwright happy path green.

## Output
- PHASE_LOG.md with screenshots (in /docs/screenshots) of each major
  page and a note on any deviation from spec.

## Stop after Phase 9 and wait for confirmation.
