-- user-service Phase 2 migration
-- Tables: user_profiles, risk_profiles, kyc_documents, broker_accounts

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── user_profiles ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_profiles (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL UNIQUE,
  full_name        TEXT,
  date_of_birth    DATE,
  gender           TEXT        CHECK (gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')),
  address_line1    TEXT,
  address_line2    TEXT,
  city             TEXT,
  state            TEXT,
  pincode          TEXT,
  country          TEXT        NOT NULL DEFAULT 'IN',
  occupation       TEXT,
  annual_income_paise BIGINT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_up_user_id ON user_profiles(user_id);

-- ── risk_profiles ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS risk_profiles (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL UNIQUE,
  risk_band        TEXT        NOT NULL CHECK (risk_band IN ('CONSERVATIVE', 'MODERATE', 'AGGRESSIVE', 'SPECULATIVE')),
  score            INTEGER     NOT NULL CHECK (score BETWEEN 0 AND 100),
  questionnaire    JSONB       NOT NULL DEFAULT '{}',
  assessed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rp_user_id ON risk_profiles(user_id);

-- ── kyc_documents ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS kyc_documents (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL,
  doc_type         TEXT        NOT NULL CHECK (doc_type IN ('PAN', 'AADHAAR', 'PASSPORT', 'VOTER_ID', 'DRIVING_LICENSE')),
  status           TEXT        NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  s3_key           TEXT,
  rejection_reason TEXT,
  verified_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kyc_user_id ON kyc_documents(user_id);

-- ── broker_accounts ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS broker_accounts (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL,
  broker           TEXT        NOT NULL CHECK (broker IN ('ZERODHA', 'UPSTOX', 'ANGEL', 'FYERS', 'KOTAK', 'ICICI')),
  client_id        TEXT        NOT NULL,
  display_name     TEXT,
  status           TEXT        NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACTIVE', 'INACTIVE', 'REVOKED')),
  linked_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at       TIMESTAMPTZ,
  UNIQUE(user_id, broker, client_id)
);
CREATE INDEX IF NOT EXISTS idx_ba_user_id ON broker_accounts(user_id);

-- ── updated_at triggers ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER user_profiles_updated_at
  BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER kyc_documents_updated_at
  BEFORE UPDATE ON kyc_documents
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
