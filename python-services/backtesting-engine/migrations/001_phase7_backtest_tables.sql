-- backtesting-engine Phase 7 migration

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── backtest_jobs ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS backtest_jobs (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL,
  strategy_name    TEXT        NOT NULL,
  status           TEXT        NOT NULL DEFAULT 'PENDING'
                     CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')),
  request_json     JSONB       NOT NULL DEFAULT '{}',
  result_s3_key    TEXT,
  result_metrics   JSONB,
  error            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bj_user_id  ON backtest_jobs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bj_status   ON backtest_jobs(status);

-- ── historical_prices (populated from market data feed) ────────────────────
CREATE TABLE IF NOT EXISTS historical_prices (
  id         BIGSERIAL   PRIMARY KEY,
  symbol     TEXT        NOT NULL,
  exchange   TEXT        NOT NULL DEFAULT 'NSE',
  date       DATE        NOT NULL,
  open_paise BIGINT      NOT NULL,
  high_paise BIGINT      NOT NULL,
  low_paise  BIGINT      NOT NULL,
  close_paise BIGINT     NOT NULL,
  volume     BIGINT      NOT NULL DEFAULT 0,
  UNIQUE(symbol, exchange, date)
);

CREATE INDEX IF NOT EXISTS idx_hp_symbol_date ON historical_prices(symbol, date DESC);
