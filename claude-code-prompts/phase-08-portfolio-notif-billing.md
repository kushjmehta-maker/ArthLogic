# Phase 8 — Portfolio, Notifications, Billing

Three supporting services. Implement all three together — they share
event consumers and DB design.

## A. portfolio-service

### Purpose
Compute and serve live positions, holdings, and P&L attribution per
broker_account, strategy_deployment, and user.

### Migrations
Add `positions`, `holdings`. (orders/trades from Phase 4.)

### Inputs
- Kafka `trade_events` and `order_events`.
- Periodic broker positions/holdings sync via broker-service.

### APIs
- `GET /portfolio/summary` — net equity, today's P&L, MTD, YTD.
- `GET /portfolio/positions` — live; filter by deployment.
- `GET /portfolio/holdings` — demat.
- `GET /portfolio/strategies` — per-strategy P&L attribution.
- `GET /portfolio/history` — daily P&L series.
- `GET /portfolio/exports` — CSV / PDF statements (S3 pre-signed).

### Computations
- Realized P&L: from trades (FIFO).
- Unrealized: positions × (LTP − avg_price) − costs.
- Strategy attribution: trades carry deployment_id (set by OMS); roll
  up.
- Tax estimate (advisory only): STCG/LTCG approximated; clear
  disclaimer.

### Acceptance
- Snapshot consistency: sum of strategy-level P&L = account total.
- Reconciliation alarm if portfolio diverges from broker by ₹100+ for
  60s.

## B. notification-service

### Purpose
Deliver in-app, email, SMS, and (later) push notifications.

### Migrations
Add `notifications` and `notification_templates`.

### Architecture
- Kafka consumer of `user_notifications`, `risk_events`,
  `order_events`, `trade_events`, `billing_events`.
- Template registry (handlebars) per channel.
- Channel abstractions:
  - email via SES (prod) / Mailhog (dev).
  - sms via MSG91 (prod) / stdout (dev).
  - in-app: stored in DB + WebSocket fanout.
  - push: stub interface.

### User preferences
- `notification_preferences` table per user with per-event-type and
  per-channel toggles.
- Quiet hours (default 22:00–07:00 IST for non-critical).

### Critical channels
Some events (kill switch, margin call, REJECTED orders) bypass quiet
hours and ride SMS in addition to email.

### Acceptance
- Trade fill → push, email, in-app within 5s of `trade_events`.
- Risk breach → SMS within 10s.
- Daily 07:30 IST digest job for previous day's P&L.

## C. billing-service

### Purpose
Subscriptions, invoices, GST-ready receipts, payment provider
integration.

### Migrations
Add `plans`, `subscriptions`, `invoices`, `payments`,
`tax_invoice_meta`.

### Provider
**Razorpay** as the primary payment provider. Subscriptions via
Razorpay Subscriptions API. Indian-friendly payment methods (UPI,
cards, netbanking). Mandate flows for recurring billing.

### Plans
Seed Starter / Pro / Quant per `docs/01-business-plan.md`. Plan
features stored as JSONB.

### APIs
- `GET /billing/plans` — list + features.
- `POST /billing/subscriptions` — start trial / paid plan.
- `POST /billing/subscriptions/cancel`
- `POST /billing/payment-methods` — manage UPI mandate / card.
- `GET /billing/invoices` — list.
- `GET /billing/invoices/:id/pdf` — pre-signed S3 URL.
- `POST /webhooks/razorpay` — verify, persist `webhook_events`,
  apply state changes.

### GST
- Invoice generated on every charge with valid GSTIN of the company,
  user state-of-supply, HSN/SAC code (998314 or relevant).
- Place-of-supply: B2C, recipient state from user_profile.
- Cumulative invoice numbering with prefix (`ARTH-FY26-000001`),
  reset per financial year.

### Trial → paid
- 15-day trial on signup; after trial, prompt user to subscribe;
  block automation if no plan.

### Acceptance
- Sandbox Razorpay flow: signup → trial → upgrade to Pro → invoice
  generated → cancel → state correct.
- Webhook events idempotent and verified.

## Output
PHASE_LOG.md entry covering each of the three services + an updated
service map.

## Stop after Phase 8 and wait for confirmation.
