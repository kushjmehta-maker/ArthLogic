-- Phase 8: Billing service schema
CREATE TYPE subscription_status AS ENUM ('CREATED', 'AUTHENTICATED', 'ACTIVE', 'PENDING', 'HALTED', 'CANCELLED', 'COMPLETED', 'EXPIRED');
CREATE TYPE invoice_status AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'VOID');

CREATE TABLE IF NOT EXISTS subscription_plans (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL UNIQUE,
  description         TEXT,
  amount_paise        BIGINT NOT NULL,          -- base amount (excl GST)
  gst_rate            NUMERIC(5,4) NOT NULL DEFAULT 0.18,
  interval_unit       TEXT NOT NULL DEFAULT 'monthly',  -- monthly/quarterly/yearly
  interval_count      INT NOT NULL DEFAULT 1,
  razorpay_plan_id    TEXT UNIQUE,
  features            JSONB NOT NULL DEFAULT '[]',
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed standard plans
INSERT INTO subscription_plans (name, description, amount_paise, interval_unit) VALUES
  ('STARTER',    'Up to 5 active strategies, basic analytics',        49900, 'monthly'),
  ('PRO',        'Up to 20 strategies, advanced analytics, priority', 199900, 'monthly'),
  ('ENTERPRISE', 'Unlimited strategies, dedicated support, custom',   999900, 'monthly')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS subscriptions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL,
  plan_id               UUID NOT NULL REFERENCES subscription_plans(id),
  razorpay_subscription_id TEXT UNIQUE,
  status                subscription_status NOT NULL DEFAULT 'CREATED',
  current_start         TIMESTAMPTZ,
  current_end           TIMESTAMPTZ,
  paid_count            INT NOT NULL DEFAULT 0,
  remaining_count       INT,
  short_url             TEXT,
  notes                 JSONB NOT NULL DEFAULT '{}',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS subscriptions_user_id_idx ON subscriptions (user_id);
CREATE INDEX IF NOT EXISTS subscriptions_razorpay_id_idx ON subscriptions (razorpay_subscription_id);

CREATE TABLE IF NOT EXISTS invoices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  subscription_id UUID REFERENCES subscriptions(id),
  invoice_number  TEXT NOT NULL UNIQUE,
  status          invoice_status NOT NULL DEFAULT 'DRAFT',
  base_amount_paise  BIGINT NOT NULL,
  gst_amount_paise   BIGINT NOT NULL,
  total_amount_paise BIGINT NOT NULL,
  gst_number      TEXT,
  company_name    TEXT,
  razorpay_payment_id TEXT,
  period_start    TIMESTAMPTZ,
  period_end      TIMESTAMPTZ,
  issued_at       TIMESTAMPTZ,
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS invoices_user_id_idx ON invoices (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS invoices_subscription_idx ON invoices (subscription_id);
