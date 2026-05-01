# Phase 2 — Auth + User foundation

Build `auth-service` and `user-service` to production quality. These two
services are the trust boundary for everything that follows.

> Read `docs/04-data-model.md` (sections 1–4) and `docs/06-security-risk.md`
> Part 1 before starting. Migrations from Phase 1 only created `users`;
> this phase extends.

## Deliverables

### auth-service

#### Endpoints (Fastify + zod-validated bodies)
- `POST /auth/signup` — body: `{ email, phone, password }`. Creates
  user, sends email+SMS OTP, returns 202 + verification id.
- `POST /auth/verify-email` — `{ verificationId, code }`.
- `POST /auth/verify-phone` — `{ verificationId, code }`.
- `POST /auth/login` — `{ email, password, mfaCode? }`. Returns access
  + refresh + sets `Set-Cookie` for refresh (HttpOnly, Secure,
  SameSite=Strict).
- `POST /auth/refresh` — uses refresh cookie; rotates refresh.
- `POST /auth/logout` — revokes current session.
- `POST /auth/logout-all` — revokes all sessions for the user.
- `POST /auth/forgot-password` — `{ email }`.
- `POST /auth/reset-password` — `{ token, newPassword }`.
- `POST /auth/mfa/setup-totp` — auth required; returns secret +
  otpauth URL.
- `POST /auth/mfa/verify-totp` — first verification activates MFA.
- `POST /auth/mfa/disable` — auth required; needs current password.
- `GET /auth/sessions` — list active sessions.
- `DELETE /auth/sessions/:id` — revoke a session.
- `GET /auth/me` — returns minimal user info.

#### Implementation rules
- **argon2id** via `@node-rs/argon2` with sane params (m=64MB, t=3, p=4).
- **JWT** with EdDSA (ed25519) keys; access token 10 min, refresh 7d.
- Refresh tokens stored hashed (SHA-256) in `user_sessions`; rotated
  on every refresh; old refresh marked revoked.
- Rate limits in Redis:
  - login: 5/15min/email, 20/15min/IP
  - signup: 5/hour/IP
  - reset request: 3/hour/email
- Lockout after 10 failed login attempts; admin unlock only.
- Email + SMS providers abstracted behind interface; in dev, route
  email to mailhog and SMS to a stdout sink.
- Device tracking: client sends a long-lived `x-device-id`; we record
  device + UA + IP in `user_sessions`.
- Login from new device → notification + optional step-up MFA.
- TOTP via `otplib`; backup codes (10) generated on activation.
- WebAuthn: scaffolded interface but not implemented this phase.

#### Migrations (this phase adds)
- `users` already exists; ALTER to add `phone`, `mfa_*`, `pan_hash`.
- New: `email_verifications`, `phone_verifications`,
  `password_resets`, `user_sessions` (matching `docs/04-data-model.md`).

### user-service

#### Endpoints
- `GET /me/profile` / `PATCH /me/profile`
- `POST /me/risk-profile/start`
- `POST /me/risk-profile/answer` — `{ questionId, answer }`
- `POST /me/risk-profile/finalize` — computes score + band
- `GET /me/preferences` / `PATCH /me/preferences`
- `POST /me/kyc/initiate` (stub: integrate KRA-KYC API later)
- `GET /me/kyc/status`
- `POST /me/consents` — `{ consentType, version }`; persists
  `user_consents` with IP + UA + evidence snapshot

#### Migrations (this phase adds)
- `user_profiles`, `user_consents`, plus a `risk_profile_questions`
  reference table seeded with v1 questionnaire.

#### Risk profile scoring
- 5 multiple-choice questions; each option has weighted points.
- Final score 0–100 → band (conservative 0–35, moderate 36–70,
  aggressive 71–100).
- Reasoning is stored in `user_profiles.risk_score_reasoning` (JSONB)
  for explainability.

### Cross-cutting
- All write endpoints append an `audit_logs` entry with actor, action,
  context.
- Update api-gateway to validate JWT and forward `x-user-id`,
  `x-session-id` headers downstream. Public routes whitelisted.
- Add an `auth-required` Fastify plugin in `libs/auth-middleware`
  shared package.
- Add OpenAPI spec generation per service (`@fastify/swagger`).

### Tests
- Unit: token generation, password hashing, MFA verify, rate limit
  buckets, risk score scoring.
- Integration: full signup → verify → login → refresh → logout flow
  using Testcontainers Postgres + Redis.
- Negative: reused refresh tokens, wrong MFA, expired tokens, locked
  accounts, rate-limited replays.
- Property test: rotating refresh tokens never gives access to the
  previous one.

### Acceptance
- A new user can sign up, verify email + phone (mailhog/log), set up
  MFA, log in, hit `/me/profile`, set risk profile, log out.
- All endpoints validated with zod; error responses are RFC-7807
  (problem+json).
- `audit_logs` populated for every state-changing call.
- Coverage on auth-service ≥ 90%.

### Curl examples (include in service README)
```
curl -X POST $API/auth/signup -d '{"email":"k@x.in","phone":"+919...","password":"Aa1!aaaa"}'
curl -X POST $API/auth/login   -d '{"email":"k@x.in","password":"Aa1!aaaa"}'
```

### Output
- PHASE_LOG.md entry summarising endpoints, schemas, and any decisions.
- Update `docs/04-data-model.md` if any column added beyond plan.

## Stop after Phase 2 and wait for confirmation.
