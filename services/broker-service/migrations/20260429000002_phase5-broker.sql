-- broker-service Phase 5 migration

-- ── broker_tokens ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS broker_tokens (
  id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID        NOT NULL,
  broker                  TEXT        NOT NULL CHECK (broker IN ('ZERODHA','UPSTOX','ANGEL','FYERS','KOTAK','ICICI')),
  access_token_encrypted  TEXT        NOT NULL,
  expires_at              TIMESTAMPTZ NOT NULL,
  revoked_at              TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bt_user_broker ON broker_tokens(user_id, broker, expires_at DESC);
