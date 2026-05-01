# 06 — Security & Risk Engine

This document covers two things together because they're entangled:

1. **Application security** — protecting users, money, and data.
2. **Risk engine** — protecting users from runaway strategies.

---

## Part 1: Application security

### Threat model (top categories)

| Threat                           | Mitigation                                                  |
| -------------------------------- | ----------------------------------------------------------- |
| Account takeover                 | Argon2id password hashing, MFA (TOTP first, WebAuthn later), device binding, anomaly login alerts |
| Stolen broker tokens             | KMS-encrypted at rest, rotated daily, never logged, scoped by least-privilege |
| Order tampering in transit       | mTLS internal + signed JWTs; idempotency keys; signed strategy intents |
| SQL injection / XSS              | Parameterised queries; CSP headers; sanitization on all inputs |
| API abuse / scraping             | Per-user + per-IP rate limits in Redis; CAPTCHA on signup |
| Insider threat                   | Audit log on all admin actions; just-in-time access via SSO + Vault |
| DDoS                             | CloudFront + WAF + ALB rate limits                           |
| Webhook spoofing                 | Signature verification on every Razorpay / Zerodha webhook |
| Supply chain (NPM/PyPI)          | Pinned versions; renovate bot with security review; sbom    |
| Secret leakage                   | git-secrets pre-commit; truffleHog in CI; AWS Secrets Manager only |

### AuthN/AuthZ
- Passwords hashed with **argon2id** (memory-hard).
- Sessions: short-lived JWT access (10 min) + opaque refresh stored
  hashed in DB; rotation on use.
- MFA: TOTP at GA. WebAuthn (passkeys) post-launch.
- Device fingerprint stored per session; force re-auth on mismatch.
- Login throttling: 5/15 min/IP; 3/15 min/email; soft-lock after 10
  failed attempts/email.
- Password reset: signed token, single-use, 30-min expiry.

### Secrets
- AWS Secrets Manager + IRSA (IAM roles for service accounts).
- Local dev: 1Password / `.env` excluded from git.
- Rotated on schedule; broker tokens rotated on every successful
  refresh; rotation events audited.

### Encryption
- TLS 1.3 in transit, all hops.
- KMS at rest for sensitive columns (broker tokens, MFA secrets).
- S3 server-side encryption + Object Lock for audit data.
- Backup encryption + cross-region replication.

### Network
- VPC with private subnets for app + data.
- ALB only public; everything else in private subnets.
- Security groups locked down to least privilege.
- Egress filtering for outbound calls (broker, Razorpay, KRA whitelisted).

### Logging hygiene
- **Never log:** passwords, tokens, OTPs, full PAN, full Aadhaar, full
  card numbers.
- Mask PII in logs (e.g., email → `k****@gmail.com`).
- Trace IDs propagate but no PII-bearing fields in trace tags.

### Incident response
- On-call rotation from Phase 11 onward.
- Severity matrix S0–S3 with response SLAs.
- Public status page (status.arthlogic.in).
- 72-hour post-mortem standard.

### Vulnerability management
- Dependency scanning (Snyk / GitHub Dependabot).
- Quarterly external pentest from Phase 11.
- Bug bounty (HackerOne private then public) post-launch.
- SBOM generated on every release.

### Compliance crosswalk
- ISO 27001 readiness from Phase 11.
- SOC 2 Type I within 12 months of launch (we already designed for it
  with audit logs, access controls, change mgmt).
- DPDP Act 2023 obligations reviewed.

---

## Part 2: Risk engine (mission-critical)

The risk engine is the **single most important service** in this
system. Bugs here can cost users real money. It is built as a
**hard, fast, deterministic gate** in front of every order.

### Where it sits
```
Strategy / manual ticket
        │
        ▼
   order-service
        │   (1) build OrderIntent
        ▼
   risk-service ◄── (2) sync rule eval; <50ms p99
        │
        ▼
   PASS / BLOCK / WARN
        │
        ▼
   broker-service ── if PASS
```

### Rule classes

#### A. Pre-trade hard checks (synchronous, blocking)
1. **Margin sufficiency** — required margin computed; available margin
   fetched from broker (cached <30s); if available < required + buffer,
   BLOCK.
2. **Max capital per trade** — order notional vs. user-configured cap.
3. **Max open positions** — count of (strategy_deployment_id) currently
   open.
4. **Duplicate order guard** — within last N seconds for the same
   instrument/side/qty/strategy, BLOCK unless idempotency key matches.
5. **Exchange timing guard** — instrument's exchange must be open;
   buffer 30s before close for non-exit orders.
6. **Leverage guard** — implied leverage > strategy-level cap → BLOCK.
7. **Exposure concentration limit** — single instrument > X% of total
   user capital → BLOCK.
8. **Lot-size / tick-size guard** — F&O lot multiples; tick alignment.
9. **Circuit / band check** — if instrument is in upper/lower circuit,
   route only as exit; entries BLOCKED.
10. **Symbol allow-list** — strategy declares its symbol universe;
    orders outside it are BLOCKED.

#### B. Strategy-level controls
11. **Strategy max drawdown** — if running drawdown > strategy-defined
    cap, pause strategy.
12. **Daily loss limit** — strategy realised+unrealised P&L for the
    day < -X → block new entries; allow exits.
13. **Consecutive loss guard** — N consecutive losing trades → pause.
14. **Trade frequency throttle** — max orders/min and orders/day per
    strategy.

#### C. Account-level controls
15. **Account drawdown guard** — across all strategies.
16. **Global kill switch** — engaged user (or platform) → all entries
    BLOCKED; only flatten orders allowed.
17. **Compliance kill switch** — admin/compliance can engage globally.

#### D. Live monitoring (async, every minute)
18. **MTM shock monitor** — if portfolio MTM moves > X% within Y
    minutes, alert + optionally pause.
19. **Broker health monitor** — error rate / latency / stale margins.
20. **Strategy pause/resume** — based on rule firings.

### Outcomes
Every rule emits one of:
- `PASS` — allow.
- `BLOCK` — refuse the order; emit `risk_event` with reason.
- `WARN` — allow but emit warning event (optional channel-out
  notification).

### Rule engine implementation

The risk-service uses a rule engine (custom, not third-party for v1)
where each rule is a class:

```ts
// services/risk-service/src/rules/MaxCapitalPerTrade.ts
import { RiskRule, RuleContext, RuleOutcome } from "@arthlogic/risk-types";

export class MaxCapitalPerTrade implements RiskRule {
  readonly key = "max_capital_per_trade";

  async evaluate(ctx: RuleContext): Promise<RuleOutcome> {
    const cap = await ctx.limits.lookup("max_capital_per_trade", ctx);
    const notional = ctx.order.quantity * (ctx.order.price ?? ctx.market.ltp);
    if (notional > cap.value) {
      return ctx.block({
        reason: "Order notional exceeds per-trade cap",
        details: { notional, cap: cap.value },
      });
    }
    return ctx.pass();
  }
}
```

Rules are registered in a manifest; evaluated in a deterministic
order; first BLOCK short-circuits.

### Performance guarantees
- p99 evaluation < 50ms.
- Stateless service; horizontally scalable.
- Margin/positions cached in Redis with short TTL (10–30s).
- Concurrency safety: a Redis lock per (broker_account, instrument)
  during evaluation+placement to prevent races.

### Failure modes
- Risk-service down → OMS BLOCKS all orders by default (fail-closed),
  with admin-override for emergencies.
- Cache miss → falls back to live broker call; if broker is also down,
  BLOCK.
- Rule throws → log + BLOCK that order + alert ops.

### Tests
- Each rule has unit tests with positive, negative, edge, and
  exception cases.
- Property-based tests on rule combinations for invariants (e.g.,
  "no order ever passes when kill switch engaged").
- Replay tests using historical `order_intents` from staging
  reproduced against new rule versions.

### Auditability
- Every `risk_events` row stores the full input context (order intent,
  limits in effect, market snapshot, version) so any decision can be
  replayed and explained.
- Audit log entry per evaluation outcome.
- UI for support to view "why this order was blocked".

### Kill switch UX
- User-side: prominent button in user menu + on every strategy page.
- Admin-side: per-user, per-strategy, and global. Requires 2-person
  approval for global engage (4-eyes rule).
- Engagement is logged with reason + actor + timestamp.
- Disengaging resumes only after explicit per-strategy confirmation.

### Risk dashboard (admin view)
- Live counts of rule firings by rule_key.
- Top 50 users by drawdown.
- Latency / error rates of risk evaluations.
- Broker health snapshot.
