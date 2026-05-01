# 10 — Financials & Unit Economics

> All numbers are model defaults you can sensitise. Treat as a starting
> point for cofounder / investor conversations, not a forecast.

## 1. Revenue model

### Per-user revenue streams
| Stream            | Description                                       | Tech-only | RA       | RIA      |
| ----------------- | ------------------------------------------------- | --------- | -------- | -------- |
| Subscription      | Tiered monthly plan                               | ✅        | ✅       | ✅       |
| Per-strategy AUC  | bps/month on capital deployed via automation      | ✅ (cap)  | ✅       | ✅       |
| Per-trade fee     | Fixed or bps-capped exec fee                      | ✅ (cap)  | ✅ (cap) | ✅ (cap) |
| Performance fee   | % of profits over high-water mark                 | ❌        | ❌       | ✅ (cap) |
| Marketplace rev share | Revenue split with strategy authors           | ✅        | ✅       | ✅       |
| API access        | Pro/Quant API for power users                     | ✅        | ✅       | ✅       |

Performance fees only allowed under RIA posture and within SEBI
RIA-prescribed structures and caps.

### Plan economics (defaults)
| Plan       | Price/mo | Avg gross margin | Notes                           |
| ---------- | -------- | ---------------- | ------------------------------- |
| Starter    | ₹499     | ~85%             | Cloud + payments + support cost |
| Pro        | ₹1,499   | ~88%             |                                 |
| Quant      | ₹3,999   | ~90%             |                                 |
| Enterprise | ₹50,000+ | ~70%             | Higher SLA, white-label cost    |

### Per-trade exec fee (where applicable)
- **Manual trades**: ₹0 (broker charges direct).
- **Automation trades**: ₹2 per leg flat, capped at 0.05% of trade value
  (configurable per plan; Quant pays nothing on top of subscription).

### Per-strategy AUC fee
- 0.05% / month (60 bps annualised) on capital actively deployed via
  automation. Floor: ₹100/strategy/month for users below ₹2L deployed.

## 2. Unit economics (per user, blended Pro)

| Item                           | Value (₹/month) | Notes                              |
| ------------------------------ | ---------------- | --------------------------------- |
| Subscription revenue           | 1,499            | Pro plan                          |
| AUC fee (avg ₹3L deployed)     | 150              | 0.05%                             |
| Per-trade fees (~30 trades/mo) | 60               | After cap                         |
| **Gross revenue per user**     | **1,709**        |                                   |
| Cloud cost                     | (90)             | Compute + DB + Kafka + storage    |
| Broker API cost                | (0)              | Free tier; budget for paid tiers  |
| Payments fee (Razorpay 2%)     | (34)             |                                   |
| Support/CS cost                | (40)             | At Y1 scale                       |
| **Contribution margin/mo**     | **1,545 (~90%)** |                                   |
| **CAC** (payback target ≤ 4mo) | 4,500            | Blended digital + creator         |
| **LTV** (24-mo avg lifespan)   | 37,080           | LTV/CAC ≈ 8.2 (healthy)           |

Levers to watch: churn (especially after first strategy losing month),
trade volume per user (drives AUC + per-trade fees), upsell from Starter
→ Pro.

## 3. Cost structure (Y1 monthly burn at full team)

| Category                  | ₹/month |
| ------------------------- | ------- |
| Salaries (6 FTE blended)  | 18,00,000 |
| Founder ESOP-backed pay   | included |
| Cloud (AWS ap-south-1)    | 1,50,000 |
| Market data + KYC + comm. | 80,000  |
| Tools (Datadog, Linear, Notion, GitHub, Sentry, etc.) | 60,000 |
| Compliance & legal retainer | 1,00,000 |
| Office / coworking        | 60,000  |
| Marketing                 | 4,00,000 |
| Misc / buffer             | 50,000  |
| **Total**                 | **27,00,000 / mo (~₹3.2 cr/yr)** |

Pre-seed of ₹2.5 cr funds ~9 months at ramped burn (lean team Months
1–4, then full team).

## 4. 3-year P&L (illustrative)

| Metric                           | Y1            | Y2             | Y3              |
| -------------------------------- | ------------- | -------------- | --------------- |
| Active paying users (EOY)        | 5,000         | 50,000         | 2,00,000        |
| ARPU (₹/mo blended)              | 1,200         | 1,400          | 1,800           |
| ARR (EOY)                        | ₹7.2 cr       | ₹84 cr         | ₹432 cr         |
| Recognised revenue (year)        | ₹3.0 cr       | ₹35 cr         | ₹220 cr         |
| Gross margin                     | 75%           | 82%            | 86%             |
| Sales & marketing                | ₹4.5 cr       | ₹35 cr         | ₹120 cr         |
| Tech / R&D                       | ₹3.5 cr       | ₹15 cr         | ₹45 cr          |
| G&A + compliance                 | ₹1.5 cr       | ₹6 cr          | ₹20 cr          |
| **Operating loss / profit**      | (₹7 cr)       | (₹17 cr)       | ~₹4 cr profit   |
| Cumulative funding to date       | ₹2.5 cr       | ₹25 cr         | ₹150 cr         |

These are illustrative scenarios for planning; investors will sensitise.

## 5. Key sensitivities
| Lever                          | Direction of impact                               |
| ------------------------------ | ------------------------------------------------- |
| First-month churn after loss   | If >15%, LTV halves. Mitigation: paper trade default + risk caps. |
| Broker partner deal (rev share)| Can move CAC down 30–40%.                         |
| Performance fee enabled (RIA)  | +25–35% ARPU on Quant + Enterprise tiers.         |
| Mobile launch month            | Each month earlier ≈ +20% activation rate.        |
| F&O lot regulatory changes     | -15% trade volume per user worst case.            |

## 6. Use of pre-seed (₹2.5 cr → 9 months)
| Bucket                              | %    | ₹           |
| ----------------------------------- | ---- | ----------- |
| Engineering salaries (3 FTE)        | 50%  | 1.25 cr     |
| Founder + ops                       | 12%  | 30 lakh     |
| Cloud + tooling                     | 6%   | 15 lakh     |
| Marketing experiments               | 14%  | 35 lakh     |
| Compliance + legal (incl RA app)    | 10%  | 25 lakh     |
| Buffer (regulatory + opportunistic) | 8%   | 20 lakh     |

## 7. Bookkeeping conventions for the platform itself
- All money in **paise** (integer) at the database layer; never floating point.
- All P&L computations use Decimal (Python) / `bignumber.js` (Node).
- Subscription billing day is fixed per user (not 1st-of-month — smooths
  cash flow / support load).
- GST: 18% on subscription / per-trade exec fee. GST-ready invoices from
  day 1; place-of-supply rules applied per user PAN/state.
- TDS on referral payouts handled in billing service.
