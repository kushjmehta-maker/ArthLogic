-- Phase 8: Portfolio service schema
-- positions: intraday/MIS open positions (reset daily)
CREATE TABLE IF NOT EXISTS positions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  trading_symbol  TEXT NOT NULL,
  exchange        TEXT NOT NULL,
  product         TEXT NOT NULL CHECK (product IN ('CNC','MIS','NRML')),
  quantity        BIGINT NOT NULL DEFAULT 0,
  avg_cost_paise  BIGINT NOT NULL DEFAULT 0,
  last_price_paise BIGINT NOT NULL DEFAULT 0,
  unrealised_pnl_paise BIGINT NOT NULL DEFAULT 0,
  realised_pnl_paise   BIGINT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, trading_symbol, exchange, product)
);

CREATE INDEX IF NOT EXISTS positions_user_id_idx ON positions (user_id);

-- holdings: CNC delivery holdings (carry across days)
CREATE TABLE IF NOT EXISTS holdings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  trading_symbol  TEXT NOT NULL,
  isin            TEXT,
  exchange        TEXT NOT NULL,
  quantity        BIGINT NOT NULL DEFAULT 0,
  avg_cost_paise  BIGINT NOT NULL DEFAULT 0,
  last_price_paise BIGINT NOT NULL DEFAULT 0,
  unrealised_pnl_paise BIGINT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, trading_symbol, exchange)
);

CREATE INDEX IF NOT EXISTS holdings_user_id_idx ON holdings (user_id);

-- fifo_cost_lots: FIFO cost basis tracking for P&L calculation
CREATE TABLE IF NOT EXISTS fifo_cost_lots (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  trading_symbol  TEXT NOT NULL,
  exchange        TEXT NOT NULL,
  product         TEXT NOT NULL,
  quantity        BIGINT NOT NULL,  -- remaining unconsumed quantity
  cost_paise      BIGINT NOT NULL,  -- per-unit cost in paise
  trade_date      DATE NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS fifo_lots_user_symbol_idx ON fifo_cost_lots (user_id, trading_symbol, exchange, product, trade_date);

-- pnl_summary: daily P&L aggregation per user
CREATE TABLE IF NOT EXISTS pnl_summary (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL,
  trade_date            DATE NOT NULL,
  realised_pnl_paise    BIGINT NOT NULL DEFAULT 0,
  unrealised_pnl_paise  BIGINT NOT NULL DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, trade_date)
);

CREATE INDEX IF NOT EXISTS pnl_summary_user_date_idx ON pnl_summary (user_id, trade_date DESC);
