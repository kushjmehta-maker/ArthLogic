# 04 — Data Model

> Canonical PostgreSQL schema. Money columns are `BIGINT` in *paise*.
> Quantity columns are integers (no fractional shares in India for now).
> Timestamps are `TIMESTAMPTZ` UTC. All tables have `created_at`,
> `updated_at`, and `version` (for optimistic locking where needed).

## Table inventory
1. users
2. user_profiles
3. user_sessions
4. user_consents
5. brokers
6. broker_accounts
7. broker_tokens (encrypted)
8. instruments
9. strategies
10. strategy_versions
11. strategy_deployments
12. orders
13. order_events
14. trades
15. positions
16. holdings
17. risk_limits
18. risk_events
19. plans
20. subscriptions
21. invoices
22. payments
23. notifications
24. audit_logs
25. webhook_events
26. kill_switch_state

---

## 1. `users`
| Column            | Type         | Notes                              |
| ----------------- | ------------ | ---------------------------------- |
| id                | UUID PK      |                                    |
| email             | TEXT UNIQUE  | citext                             |
| email_verified_at | TIMESTAMPTZ  |                                    |
| phone             | TEXT         | E.164                              |
| phone_verified_at | TIMESTAMPTZ  |                                    |
| password_hash     | TEXT         | argon2id                           |
| status            | TEXT         | active / suspended / closed        |
| mfa_enabled       | BOOLEAN      | default false                      |
| mfa_secret        | BYTEA        | encrypted at rest                  |
| pan_hash          | TEXT         | hash of PAN, never plaintext       |
| role              | TEXT         | user / admin / compliance / support|
| created_at, updated_at, deleted_at | TIMESTAMPTZ |                  |

Indexes: `email`, `phone`, `pan_hash`.

## 2. `user_profiles`
| Column                | Type     | Notes                            |
| --------------------- | -------- | -------------------------------- |
| user_id (PK, FK)      | UUID     |                                  |
| full_name             | TEXT     |                                  |
| date_of_birth         | DATE     |                                  |
| gender                | TEXT     | optional                         |
| state, city, pincode  | TEXT     |                                  |
| risk_score            | INT      | 0–100                            |
| risk_band             | TEXT     | conservative / moderate / aggressive |
| time_horizon          | TEXT     | enum                             |
| capital_band          | TEXT     | enum                             |
| active_time_band      | TEXT     | enum                             |
| preferred_language    | TEXT     | en / hi / ...                    |
| onboarding_state      | TEXT     | step machine                     |

## 3. `user_sessions`
| Column          | Type        | Notes                               |
| --------------- | ----------- | ----------------------------------- |
| id              | UUID PK     |                                     |
| user_id         | UUID FK     |                                     |
| device_id       | TEXT        | client-generated, persistent        |
| device_name     | TEXT        | "Chrome on macOS"                   |
| ip              | INET        |                                     |
| user_agent      | TEXT        |                                     |
| refresh_token_hash | TEXT     | hash, not the raw token             |
| expires_at      | TIMESTAMPTZ |                                     |
| revoked_at      | TIMESTAMPTZ |                                     |

## 4. `user_consents`
Captures every legally-relevant consent (terms, privacy, advisory,
strategy enablement, kill switch override, etc.).
| Column          | Type        |
| --------------- | ----------- |
| id              | UUID PK     |
| user_id         | UUID FK     |
| consent_type    | TEXT        |
| version         | TEXT        |
| accepted_at     | TIMESTAMPTZ |
| ip, user_agent  | TEXT        |
| evidence_blob   | JSONB       | snapshot of text and UI shown       |

## 5. `brokers`
| Column        | Type      | Notes                         |
| ------------- | --------- | ----------------------------- |
| id            | TEXT PK   | "zerodha", "angelone", "dhan" |
| display_name  | TEXT      |                               |
| status        | TEXT      | active / paused / disabled    |
| capabilities  | JSONB     | { equities: true, fno: true } |
| oauth_config  | JSONB     |                               |

## 6. `broker_accounts`
| Column            | Type       | Notes                                |
| ----------------- | ---------- | ------------------------------------ |
| id                | UUID PK    |                                      |
| user_id           | UUID FK    |                                      |
| broker_id         | TEXT FK    |                                      |
| broker_user_id    | TEXT       | the user's id at the broker          |
| nickname          | TEXT       | "Zerodha — primary"                  |
| status            | TEXT       | linked / expired / revoked           |
| linked_at         | TIMESTAMPTZ|                                      |
| revoked_at        | TIMESTAMPTZ|                                      |

## 7. `broker_tokens`
| Column            | Type       | Notes                                |
| ----------------- | ---------- | ------------------------------------ |
| broker_account_id | UUID PK    |                                      |
| access_token      | BYTEA      | encrypted (KMS), rotated daily        |
| refresh_token     | BYTEA      | encrypted                             |
| token_meta        | JSONB      | scope, expiry                         |
| issued_at, expires_at | TIMESTAMPTZ |                                  |

## 8. `instruments`
| Column           | Type       | Notes                              |
| ---------------- | ---------- | ---------------------------------- |
| id               | UUID PK    |                                    |
| exchange         | TEXT       | NSE / BSE / NFO / BFO              |
| segment          | TEXT       | EQ / FUT / OPT                     |
| symbol           | TEXT       |                                    |
| isin             | TEXT       |                                    |
| token            | TEXT       | exchange instrument token          |
| lot_size         | INT        |                                    |
| tick_size        | NUMERIC    |                                    |
| expiry           | DATE       | null for equities                  |
| strike, opt_type | NUMERIC, TEXT |                                |
| meta             | JSONB      |                                    |

## 9. `strategies`
| Column          | Type      |
| --------------- | --------- |
| id              | UUID PK   |
| slug            | TEXT      |
| display_name    | TEXT      |
| asset_class     | TEXT      |
| risk_band       | TEXT      |
| min_capital_inr | BIGINT    |
| status          | TEXT      | published / draft / archived |
| short_desc      | TEXT      |
| long_desc_md    | TEXT      |
| author          | TEXT      | "platform" or third-party id |

## 10. `strategy_versions`
| Column            | Type    |
| ----------------- | ------- |
| id                | UUID PK |
| strategy_id       | UUID FK |
| semver            | TEXT    | 1.0.0                          |
| git_sha           | TEXT    | immutable code pointer         |
| code_path         | TEXT    | strategies/momentum_rotation.py |
| default_params    | JSONB   |                                |
| backtest_summary  | JSONB   | metrics from latest backtest   |
| compliance_signed_off_by | UUID | user_id of approver           |
| created_at        | TIMESTAMPTZ |                            |

## 11. `strategy_deployments`
| Column                  | Type    |
| ----------------------- | ------- |
| id                      | UUID PK |
| user_id                 | UUID FK |
| broker_account_id       | UUID FK |
| strategy_id             | UUID FK |
| strategy_version_id     | UUID FK |
| status                  | TEXT    | running / paused / stopped |
| capital_allocation_inr  | BIGINT  |
| params                  | JSONB   | overrides on default_params |
| started_at, stopped_at  | TIMESTAMPTZ |                       |

## 12. `orders`
The core order ledger.
| Column                  | Type    |
| ----------------------- | ------- |
| id                      | UUID PK |
| user_id                 | UUID FK |
| broker_account_id       | UUID FK |
| strategy_deployment_id  | UUID FK NULL | null = manual                 |
| idempotency_key         | TEXT UNIQUE |                            |
| client_order_id         | TEXT    | sent to broker                  |
| broker_order_id         | TEXT    | returned by broker              |
| instrument_id           | UUID FK |                                 |
| side                    | TEXT    | BUY / SELL                      |
| product                 | TEXT    | CNC / MIS / NRML                |
| order_type              | TEXT    | MARKET / LIMIT / SL / SL_M      |
| price                   | BIGINT  | paise; null for market          |
| trigger_price           | BIGINT  | for SL types                    |
| quantity                | INT     |                                 |
| filled_quantity         | INT     |                                 |
| state                   | TEXT    | enum (see OMS phase)            |
| reason                  | TEXT    | for REJECTED/FAILED states      |
| placed_at, updated_at   | TIMESTAMPTZ |                             |

Indexes: `(user_id, placed_at)`, `(broker_order_id)`, `(state)`,
`(strategy_deployment_id, placed_at)`.

## 13. `order_events`
Append-only event log per order.
| Column     | Type        |
| ---------- | ----------- |
| id         | UUID PK     |
| order_id   | UUID FK     |
| event_type | TEXT        | state transition + payload       |
| payload    | JSONB       |                                  |
| from_state | TEXT        |                                  |
| to_state   | TEXT        |                                  |
| occurred_at| TIMESTAMPTZ |                                  |
| source     | TEXT        | oms / broker / reconciler / user |

## 14. `trades`
The actual fills.
| Column        | Type    |
| ------------- | ------- |
| id            | UUID PK |
| order_id      | UUID FK |
| broker_trade_id | TEXT  |
| instrument_id | UUID FK |
| side          | TEXT    |
| quantity      | INT     |
| price         | BIGINT  | paise                          |
| brokerage     | BIGINT  |                                |
| taxes         | JSONB   | stt, gst, exchange, sebi, stamp |
| executed_at   | TIMESTAMPTZ |                            |

## 15. `positions`
Live, mutable per (broker_account, instrument).
| Column            | Type    |
| ----------------- | ------- |
| id                | UUID PK |
| broker_account_id | UUID FK |
| instrument_id     | UUID FK |
| quantity_net      | INT     |
| avg_price         | BIGINT  |
| realized_pnl      | BIGINT  |
| unrealized_pnl    | BIGINT  |
| as_of             | TIMESTAMPTZ |

## 16. `holdings`
Demat holdings (T+1 settled).
Same shape as positions plus `delivery_quantity`.

## 17. `risk_limits`
| Column          | Type    |
| --------------- | ------- |
| id              | UUID PK |
| scope_type      | TEXT    | global / user / strategy / deployment |
| scope_id        | UUID    |                                |
| rule_key        | TEXT    | e.g. max_capital_per_trade     |
| rule_value      | JSONB   | { value: 50000, unit: "INR" }  |
| active_from, active_to | TIMESTAMPTZ |                       |

## 18. `risk_events`
| Column          | Type    |
| --------------- | ------- |
| id              | UUID PK |
| user_id         | UUID FK |
| deployment_id   | UUID FK NULL |                          |
| order_id        | UUID FK NULL |                          |
| rule_key        | TEXT    |                                |
| outcome         | TEXT    | blocked / warned / triggered    |
| context         | JSONB   | inputs that produced the call   |
| occurred_at     | TIMESTAMPTZ |                            |

## 19. `plans`
| Column         | Type    |
| -------------- | ------- |
| id             | TEXT PK | "starter", "pro", "quant"      |
| price_inr      | BIGINT  | per month, paise               |
| features       | JSONB   | quotas, capabilities           |
| status         | TEXT    | active / archived              |

## 20. `subscriptions`
| Column          | Type    |
| --------------- | ------- |
| id              | UUID PK |
| user_id         | UUID FK |
| plan_id         | TEXT FK |
| status          | TEXT    | trial / active / past_due / cancelled |
| current_period_start, current_period_end | TIMESTAMPTZ |     |
| razorpay_subscription_id | TEXT |                          |
| cancel_at_period_end | BOOLEAN |                            |

## 21. `invoices`
| Column           | Type    |
| ---------------- | ------- |
| id               | UUID PK |
| subscription_id  | UUID FK |
| number           | TEXT UNIQUE | "ARTH-2026-000123"          |
| amount_inr       | BIGINT  |                                |
| gst_inr          | BIGINT  |                                |
| status           | TEXT    | issued / paid / refunded        |
| pdf_path         | TEXT    | S3 key                          |
| issued_at        | TIMESTAMPTZ |                            |

## 22. `payments`
Standard payment record per Razorpay event.

## 23. `notifications`
| Column        | Type    |
| ------------- | ------- |
| id            | UUID PK |
| user_id       | UUID FK |
| channel       | TEXT    | inapp / email / sms / push     |
| template_id   | TEXT    |                                |
| payload       | JSONB   |                                |
| status        | TEXT    | queued / sent / failed          |
| sent_at       | TIMESTAMPTZ |                            |

## 24. `audit_logs`
Append-only.
| Column         | Type        |
| -------------- | ----------- |
| id             | UUID PK     |
| actor_type     | TEXT        | user / system / admin           |
| actor_id       | TEXT        |                                |
| action         | TEXT        | "strategy.deploy" etc          |
| target_type    | TEXT        |                                |
| target_id      | TEXT        |                                |
| context        | JSONB       |                                |
| ip, user_agent | TEXT        |                                |
| occurred_at    | TIMESTAMPTZ |                                |

Retention: 5 years online + cold-stored on S3 with Object Lock.

## 25. `webhook_events`
Stores raw inbound broker / payment webhooks for replay and dedup.
| Column          | Type    |
| --------------- | ------- |
| id              | UUID PK |
| source          | TEXT    | "zerodha", "razorpay"          |
| external_id     | TEXT    |                                |
| signature       | TEXT    |                                |
| payload         | JSONB   |                                |
| processed_at    | TIMESTAMPTZ |                            |
| dedupe_key      | TEXT UNIQUE |                            |

## 26. `kill_switch_state`
Single-row table per user (and a global row).
| Column         | Type    |
| -------------- | ------- |
| scope_type     | TEXT PK | global / user                  |
| scope_id       | TEXT PK | "global" or user_id            |
| state          | TEXT    | armed / engaged                |
| engaged_by     | TEXT    | actor                          |
| engaged_at     | TIMESTAMPTZ |                            |
| reason         | TEXT    |                                |

## ER summary
- `users` 1—N `broker_accounts` 1—N `orders`
- `users` 1—N `strategy_deployments` 1—N `orders`
- `orders` 1—N `order_events`
- `orders` 1—N `trades`
- `users` 1—N `subscriptions` 1—N `invoices` 1—N `payments`
- `risk_events` references `orders`/`deployments`/`users`
- `audit_logs` references everything

## Migration policy
- All schema changes via versioned migrations (e.g., Knex / Prisma /
  node-pg-migrate for TS, Alembic for Python).
- No DROP COLUMN in same migration as a deploy. Always *expand →
  contract* across two releases.
- Foreign keys ON DELETE RESTRICT by default. Soft-delete users via
  `deleted_at`; never CASCADE on financial tables.

## Encryption at rest
- KMS-encrypted columns: `users.password_hash`, `users.mfa_secret`,
  `users.pan_hash` (hashed, not encrypted), `broker_tokens.*`,
  `kyc_documents.*` (S3 key).
- DB at rest: AWS RDS encryption + automated backups encrypted.
