# 05 — Compliance & SEBI Posture

> **Disclaimer:** This document is engineering planning, not legal advice.
> Engage a SEBI-experienced lawyer (recommended: a firm like IC Universal
> Legal, AZB, or a boutique fintech specialist) before any registration
> filing or live launch.

## The three postures we are designing toward

We architect for *all three*; the choice is a config flag at launch.

### Posture A — Tech-only / "execution platform"
**What we are:** a software vendor that sells an automation tool to retail
users who already have broker accounts. We do not give advice. We do not
hold funds. We expose strategies that a user opts into; the user is the
investment decision-maker.

**Pros:**
- No SEBI registration *as an adviser/RA* required.
- Fastest to launch.
- Pricing flexibility (subscription, usage, AUC).

**Cons / Risks:**
- Retail-algo SEBI rules of 2025 (broker-mediated registration of
  algos) still apply. The broker registers our algorithms as
  "non-algo" or "category B algo" with the exchange depending on
  flow. We must align with broker requirements.
- We cannot use language like "recommended", "suited for you",
  "advised", "expected return" — must be careful copy.
- Cannot charge performance fees.

**Architectural impact:** strategy recommendation engine emits
"matches" not "advice"; consent screen explicitly states "you are
choosing this strategy yourself".

### Posture B — SEBI Research Analyst (RA)
**What we are:** a SEBI-registered RA. We can publish research and
strategies; we can call them "research products". We cannot manage
funds.

**Eligibility (high-level; verify with counsel):**
- Net worth requirement (currently ₹1 lakh+ for individuals, higher
  for corporates).
- Qualifications (postgrad in finance / CFA / NISM cert).
- Compliance officer.
- Annual reporting + record retention.
- Disclosures of conflict, holdings, etc. on every research piece.

**Pros:**
- Can use "recommend" / "research-backed" terminology.
- Better trust marker for paid users.

**Cons:**
- Disclosure overhead on every strategy page and email.
- Cannot give "personalized advice" beyond research.

### Posture C — SEBI Registered Investment Adviser (RIA)
**What we are:** a SEBI-registered IA. We can give personalised advice.
We can charge subscription **or** AUM-based fees (within caps).
Performance fees are **only** allowed under specific structures and
SEBI guidelines (currently restricted; verify before enabling).

**Eligibility (high-level; verify):**
- Net worth (corporate IA: ₹50 lakh).
- Qualifications + experience.
- Compliance officer.
- Annual audit by CA.
- Risk profiling, suitability, agreement with each client.
- Segregation of advisory and distribution.

**Pros:**
- Most expansive product surface ("Beginner mode" = personalised
  advisory becomes legitimately what it is).
- Higher trust marker.
- Justifies premium pricing.

**Cons:**
- Heaviest compliance load.
- Fee caps and structure restrictions.
- Cannot also be a distributor for the same client.

## Posture decision matrix
| Dimension                | Tech-only | RA   | RIA   |
| ------------------------ | --------- | ---- | ----- |
| Time to launch           | 0–1 mo    | 3 mo | 6 mo  |
| Capital required         | Low       | Med  | High  |
| Headcount cost           | 0 (consult) | 1 PT | 1 FT |
| Allowed product surface  | Med       | High | Highest |
| Restricts performance fee| Yes       | Yes  | (Restricted) |

## How the architecture supports all three

### Configuration flag
```
COMPLIANCE_POSTURE = "tech_only" | "ra" | "ria"
```
This flag drives:
- UI copy (recommended vs. matched vs. suitable for you)
- Strategy detail page disclosures
- Required consents at deployment
- Fee model availability (performance fee gated)
- Registration ID / footer block
- Email templates (footers/disclaimers)

### Consent versioning
Every consent text + version is committed in `compliance/consents/` and
referenced by ID in the `user_consents` table. When posture changes,
new consent versions are issued and re-consent is forced.

### Audit retention
- Tech-only: 5 years (general best practice).
- RA: 5 years per SEBI recordkeeping norms.
- RIA: 5 years; some specific records 6+ years.
We default to **7 years** retention to be safe.

### Disclosure surfaces (all three postures)
- Strategy detail page footer
- Strategy enable consent dialog
- Email signatures on every notification
- Public website footer
- Mobile app About page

### Required disclosures by posture
| Disclosure                              | Tech | RA | RIA |
| --------------------------------------- | ---- | -- | --- |
| "We are not an investment adviser"      | ✅   | ❌ | ❌  |
| SEBI registration number                | ❌   | ✅ | ✅  |
| Conflict of interest statement          | ✅   | ✅ | ✅  |
| Risk disclosure                         | ✅   | ✅ | ✅  |
| Past performance disclaimer             | ✅   | ✅ | ✅  |
| Suitability statement                   | ❌   | ❌ | ✅  |
| Advisory agreement                      | ❌   | ❌ | ✅  |

## Other regulatory touchpoints

### KYC & onboarding
- KRA-KYC API (CVL/Karvy/CDSL/NDML) to verify PAN-based KYC.
- DigiLocker / Aadhaar-based eKYC (with consent), via partners like
  Karza, Signzy, IDfy.
- Geofencing by IP + state to comply with state-level GST.

### IT / data
- IT Act 2000 + DPDP Act 2023 (data protection). Treat all PII as
  sensitive personal data. Consent + purpose limitation built in.
- Data localisation: per RBI guidelines, financial data of Indian
  residents stored in India. RDS Mumbai + S3 ap-south-1 default.

### AML / PMLA
- Standard PMLA obligations: KYC, suspicious transaction reporting,
  record retention. Even as tech-only, we should have an AML policy
  on file.

### Exchange / broker rules
- Per **NSE / BSE algo trading framework for retail**: every algo
  going through a broker for an end-investor must be registered with
  the exchange via the broker.
- We must integrate with Zerodha's algo registration flow (or
  AngelOne / Dhan equivalents). Each strategy version has an
  exchange algo ID per broker.

### GST / tax
- Subscription = SaaS = 18% GST.
- Place-of-supply: B2C = location of recipient (state). Required for
  invoice generation.
- TDS on creator/marketplace payouts.

## Compliance milestones (operational)
| Milestone                                              | When   |
| ------------------------------------------------------ | ------ |
| Engage counsel of record                               | Month 1|
| Privacy policy v1, ToS v1 published                    | Month 2|
| AML policy committed to repo                           | Month 3|
| Broker exchange-algo registration for v1 strategies    | Month 5|
| RA application filed (if posture B)                    | Month 7|
| RIA application filed (if posture C)                   | Month 10|
| SOC 2 readiness assessment                             | Month 9|
| Annual audit                                           | Month 12|

## Compliance-by-design hooks in code
- Every `strategy_deployment` insert must reference a valid
  `consent_id`.
- Every `order` insert must reference a valid `compliance_context`
  including posture and disclosures shown.
- Recommendation API responses include a `compliance_label`
  ("matched", "recommended", "advised") that the UI must render
  verbatim.
- Marketing content management has a "compliance review" gate: a
  flag in CMS prevents publishing without sign-off.

## What you (founder) need to do
1. Engage counsel; get a written opinion on tech-only posture's limits.
2. Decide RA vs RIA path within first 6 months based on usage.
3. Publish a public disclosures page on day 1 of soft launch.
4. Establish an internal compliance officer role (consultant in early
   months).
5. Quarterly compliance review meeting cadence.
