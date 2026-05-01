-- auth-service Phase 1 initial migration
-- Tables: users, audit_logs, _health_check

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "citext";

-- ── _health_check ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS _health_check (
  id   SERIAL PRIMARY KEY,
  ok   BOOLEAN NOT NULL DEFAULT true,
  at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO _health_check (ok) VALUES (true) ON CONFLICT DO NOTHING;

-- ── users ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email               CITEXT      NOT NULL UNIQUE,
  email_verified_at   TIMESTAMPTZ,
  phone               TEXT,
  phone_verified_at   TIMESTAMPTZ,
  password_hash       TEXT        NOT NULL,
  status              TEXT        NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'suspended', 'closed')),
  mfa_enabled         BOOLEAN     NOT NULL DEFAULT false,
  mfa_secret          BYTEA,
  pan_hash            TEXT,
  role                TEXT        NOT NULL DEFAULT 'user'
                        CHECK (role IN ('user', 'admin', 'compliance', 'support', 'bot')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_users_email       ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_phone       ON users (phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_pan_hash    ON users (pan_hash) WHERE pan_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_status      ON users (status);

-- ── user_sessions ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_sessions (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  device_id           TEXT        NOT NULL,
  device_name         TEXT,
  ip                  INET,
  user_agent          TEXT,
  refresh_token_hash  TEXT        NOT NULL,
  expires_at          TIMESTAMPTZ NOT NULL,
  revoked_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id  ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires  ON user_sessions (expires_at);

-- ── user_consents ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_consents (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  consent_type   TEXT        NOT NULL,
  version        TEXT        NOT NULL,
  accepted_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip             TEXT,
  user_agent     TEXT,
  evidence_blob  JSONB
);

CREATE INDEX IF NOT EXISTS idx_consents_user_id ON user_consents (user_id);

-- ── audit_logs ────────────────────────────────────────────────────────────────
-- Shared across services; each service has its own copy for autonomy.
-- All audit_logs are also published to the Kafka 'audit_log' topic for central aggregation.
CREATE TABLE IF NOT EXISTS audit_logs (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type   TEXT        NOT NULL CHECK (actor_type IN ('user', 'system', 'admin')),
  actor_id     TEXT        NOT NULL,
  action       TEXT        NOT NULL,
  target_type  TEXT,
  target_id    TEXT,
  context      JSONB,
  ip           TEXT,
  user_agent   TEXT,
  occurred_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_actor      ON audit_logs (actor_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action     ON audit_logs (action, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_target     ON audit_logs (target_type, target_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_occurred   ON audit_logs (occurred_at DESC);

-- ── updated_at trigger ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
