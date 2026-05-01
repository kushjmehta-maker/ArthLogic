-- order-service Phase 4 migration

-- ── orders ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID        NOT NULL,
  strategy_id           UUID,
  broker                TEXT        NOT NULL,
  exchange              TEXT        NOT NULL,
  trading_symbol        TEXT        NOT NULL,
  isin                  TEXT,
  side                  TEXT        NOT NULL CHECK (side IN ('BUY', 'SELL')),
  product               TEXT        NOT NULL CHECK (product IN ('CNC', 'MIS', 'NRML')),
  order_type            TEXT        NOT NULL CHECK (order_type IN ('MARKET', 'LIMIT', 'SL', 'SL-M')),
  quantity              INTEGER     NOT NULL CHECK (quantity > 0),
  price_paise           BIGINT,
  trigger_price_paise   BIGINT,
  state                 TEXT        NOT NULL DEFAULT 'PENDING'
                          CHECK (state IN ('PENDING','VALIDATION','VALIDATED','SUBMITTED','OPEN',
                                           'PARTIAL_FILL','TRIGGER_PENDING','FILLED','REJECTED',
                                           'CANCELLED','UNKNOWN_AT_BROKER')),
  broker_order_id       TEXT,
  filled_quantity       INTEGER     NOT NULL DEFAULT 0,
  average_price_paise   BIGINT,
  risk_outcome          TEXT        NOT NULL DEFAULT 'PASS',
  idempotency_key       TEXT        NOT NULL,
  tag                   TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(idempotency_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id  ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_state    ON orders(state, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_broker_id ON orders(broker_order_id) WHERE broker_order_id IS NOT NULL;

-- ── order_state_log ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_state_log (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    UUID        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_state  TEXT,
  to_state    TEXT        NOT NULL,
  reason      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_osl_order_id ON order_state_log(order_id, created_at DESC);

-- ── updated_at trigger ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

CREATE TRIGGER orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
