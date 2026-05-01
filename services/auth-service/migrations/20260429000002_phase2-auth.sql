-- Phase 2 auth-service migration
-- Extends users table, adds verification/auth tables

-- ── Extend users table for Phase 2 ───────────────────────────────────────────
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified    BOOLEAN     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS phone_verified    BOOLEAN     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mfa_pending_secret TEXT,
  ADD COLUMN IF NOT EXISTS updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Fix status to include PENDING_VERIFICATION and uppercase ACTIVE
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check
  CHECK (status IN ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'CLOSED', 'active', 'suspended', 'closed'));

-- Normalize existing rows to uppercase status
UPDATE users SET status = 'ACTIVE' WHERE status = 'active';
UPDATE users SET status = 'SUSPENDED' WHERE status = 'suspended';
UPDATE users SET status = 'CLOSED' WHERE status = 'closed';

-- Drop old mixed check and add clean check
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check
  CHECK (status IN ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'CLOSED'));

-- Fix role: normalize to uppercase
UPDATE users SET role = 'USER' WHERE role = 'user';
UPDATE users SET role = 'ADMIN' WHERE role = 'admin';
UPDATE users SET role = 'COMPLIANCE' WHERE role = 'compliance';
UPDATE users SET role = 'SUPPORT' WHERE role = 'support';
UPDATE users SET role = 'BOT' WHERE role = 'bot';

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('USER', 'ADMIN', 'COMPLIANCE', 'SUPPORT', 'BOT'));

-- Fix default status
ALTER TABLE users ALTER COLUMN status SET DEFAULT 'PENDING_VERIFICATION';
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'USER';

-- ── Fix user_sessions for Phase 2 ─────────────────────────────────────────────
ALTER TABLE user_sessions
  ADD COLUMN IF NOT EXISTS user_agent  TEXT,
  ADD COLUMN IF NOT EXISTS ip_address  TEXT,
  ADD COLUMN IF NOT EXISTS updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ── Fix user_consents for Phase 2 ─────────────────────────────────────────────
ALTER TABLE user_consents
  ADD COLUMN IF NOT EXISTS consent_version TEXT;

-- ── email_verifications ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS email_verifications (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        REFERENCES users(id) ON DELETE CASCADE,
  email        CITEXT      NOT NULL,
  code_hash    TEXT        NOT NULL,
  expires_at   TIMESTAMPTZ NOT NULL,
  used_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ev_email ON email_verifications(email);

-- ── phone_verifications ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS phone_verifications (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        REFERENCES users(id) ON DELETE CASCADE,
  phone        TEXT        NOT NULL,
  code_hash    TEXT        NOT NULL,
  expires_at   TIMESTAMPTZ NOT NULL,
  used_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pv_phone ON phone_verifications(phone);

-- ── password_resets ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS password_resets (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at   TIMESTAMPTZ NOT NULL,
  used_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pr_user ON password_resets(user_id);

-- ── mfa_backup_codes ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mfa_backup_codes (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash    TEXT        NOT NULL,
  is_pending   BOOLEAN     NOT NULL DEFAULT false,
  used_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mbc_user ON mfa_backup_codes(user_id);

-- ── login_attempts ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS login_attempts (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        REFERENCES users(id) ON DELETE SET NULL,
  ip_address   TEXT,
  success      BOOLEAN     NOT NULL DEFAULT false,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_la_user ON login_attempts(user_id, attempted_at DESC);

-- ── Relax NOT NULL on user_sessions (tokens are JWT, not stored in DB) ─────────
ALTER TABLE user_sessions ALTER COLUMN device_id DROP NOT NULL;
ALTER TABLE user_sessions ALTER COLUMN refresh_token_hash DROP NOT NULL;
