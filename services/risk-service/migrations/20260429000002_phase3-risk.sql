-- risk-service Phase 3 migration

-- ── user_risk_limits ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_risk_limits (
  user_id                    UUID        PRIMARY KEY,
  max_order_value_paise      BIGINT,
  max_daily_loss_paise       BIGINT,
  max_daily_turnover_paise   BIGINT,
  max_positions              INTEGER,
  max_pending_orders         INTEGER,
  max_orders_per_minute      INTEGER,
  kill_switch                BOOLEAN     NOT NULL DEFAULT false,
  kill_switch_strategies     UUID[]      NOT NULL DEFAULT '{}',
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- We reference risk_profiles from user-service — local copy via Kafka sync
CREATE TABLE IF NOT EXISTS risk_profiles (
  user_id     UUID        PRIMARY KEY,
  risk_band   TEXT        NOT NULL CHECK (risk_band IN ('CONSERVATIVE', 'MODERATE', 'AGGRESSIVE', 'SPECULATIVE')),
  score       INTEGER     NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── open_positions (local read cache, updated by portfolio-service events) ────
CREATE TABLE IF NOT EXISTS open_positions (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID        NOT NULL,
  trading_symbol     TEXT        NOT NULL,
  exchange           TEXT        NOT NULL,
  quantity           INTEGER     NOT NULL DEFAULT 0,
  avg_price_paise    BIGINT      NOT NULL DEFAULT 0,
  market_value_paise BIGINT      NOT NULL DEFAULT 0,
  product            TEXT        NOT NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, trading_symbol, exchange, product)
);
CREATE INDEX IF NOT EXISTS idx_op_user_id ON open_positions(user_id);

-- ── daily_pnl_cache ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS daily_pnl_cache (
  user_id       UUID        NOT NULL,
  trade_date    DATE        NOT NULL,
  pnl_paise     BIGINT      NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, trade_date)
);

-- ── user_margin_cache ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_margin_cache (
  user_id                  UUID        PRIMARY KEY,
  available_margin_paise   BIGINT      NOT NULL DEFAULT 0,
  used_margin_paise        BIGINT      NOT NULL DEFAULT 0,
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── risk_evaluations (audit log) ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS risk_evaluations (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    UUID        NOT NULL,
  user_id     UUID        NOT NULL,
  outcome     TEXT        NOT NULL CHECK (outcome IN ('PASS', 'WARN', 'BLOCK')),
  rules_json  JSONB       NOT NULL DEFAULT '[]',
  duration_ms FLOAT       NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_re_user_id ON risk_evaluations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_re_outcome ON risk_evaluations(outcome, created_at DESC);

-- ── kill_switch_audit ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS kill_switch_audit (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  activated_by UUID        NOT NULL,
  confirmed_by UUID        NOT NULL,
  action       TEXT        NOT NULL CHECK (action IN ('ACTIVATE', 'DEACTIVATE')),
  reason       TEXT        NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
