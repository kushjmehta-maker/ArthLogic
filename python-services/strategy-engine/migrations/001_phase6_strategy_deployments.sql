-- strategy-engine Phase 6 migration

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS strategy_deployments (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID        NOT NULL,
  strategy_name  TEXT        NOT NULL,
  status         TEXT        NOT NULL DEFAULT 'ACTIVE'
                   CHECK (status IN ('ACTIVE', 'PAUSED', 'STOPPED', 'ERROR')),
  params         JSONB       NOT NULL DEFAULT '{}',
  last_run_at    TIMESTAMPTZ,
  last_error     TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sd_user_id ON strategy_deployments(user_id);
CREATE INDEX IF NOT EXISTS idx_sd_status  ON strategy_deployments(status);
