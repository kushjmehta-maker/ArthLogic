# Phase 10 — Admin + Compliance Console

Internal-only Next.js app. Critical for ops, support, and (eventual)
SEBI audits.

## Scope
- Mounted at `/admin/*` of the same web app, but routed only for users
  with role `admin`, `compliance`, or `support`.
- Feature-flag access; SSO via Google Workspace at our company domain
  (use `next-auth` Google provider for admin only).
- Just-in-time elevation: `support` role must request `admin` for
  destructive actions; logged 4-eyes.

## Pages

### Audit log explorer
- Searchable, filterable by actor, target type, time range, action.
- Export CSV.
- Drill into a row → full payload + linked records.

### Risk console
- Live counts of rule firings (today/24h/7d).
- Top 50 risk events with reason + user.
- Per-rule trends.
- Kill switch:
  - Per-user engage/disengage with reason.
  - Per-strategy engage/disengage.
  - Global engage requires 4-eyes (two admin sign-offs).

### Order investigator
- Search by user / order id / broker order id.
- Full state-machine timeline + raw events + linked trades.
- Reconciliation explorer: any orders with drift flagged red.

### Reconciliation dashboard
- Drift between our positions and broker positions per account.
- Drift between our orders and broker orderbook.
- Buttons to trigger reconciliation jobs on demand.

### Strategy admin
- Strategy version table.
- Promote a version to "published" (requires compliance sign-off in
  posture B/C).
- Deprecate / archive.
- Per-version backtest archive.

### User management
- Search, filter by KYC status, role, plan.
- Suspend / unsuspend.
- View consents and consent history.
- Reset MFA / unlock account (logged).

### Compliance dossier
- Per-user export bundle (consents, KYC docs ref, orders, strategy
  deployments, audit log slice) → S3 zip pre-signed URL.
- Used for support requests, regulatory inquiries, account closure.

### Billing / finance
- Subscription health, churn cohorts, MRR/ARR computed live.
- Refund tool (with audit + reason) — limited to admin role.

### System health
- Service map (live readyz status).
- Kafka consumer lag per topic.
- DB CPU / connections.
- Broker circuit-breaker state.

## Implementation notes
- All admin actions emit `audit_logs` rows with `actor_type=admin`.
- Destructive actions go through a `useConfirmTwoStep` hook that
  requires reason text + admin password re-prompt.
- Use the same shadcn/ui components.
- Dark mode by default (admin lives there).

## Backend additions
- `services/admin-bff/` — a thin BFF that aggregates internal admin
  APIs, enforces role check, and emits audit logs.
- New endpoints on each affected service for admin-grade reads (e.g.,
  `GET /risk/admin/events`, `GET /orders/admin/search`).

## Tests
- E2E happy path of each page.
- Authorization tests: non-admin cannot reach admin routes.
- 4-eyes flows tested.

## Acceptance
- Compliance / support can use this without engineering hand-holding.
- All admin actions traceable in audit_logs.
- A user-record export bundle generates correctly.

## Output
PHASE_LOG.md entry with screenshots and a compliance crosswalk
(per-page, which SEBI/RA/RIA obligations it supports).

## Stop after Phase 10 and wait for confirmation.
