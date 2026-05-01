-- Phase 8: Notification service schema
CREATE TYPE notification_channel AS ENUM ('EMAIL', 'SMS', 'IN_APP', 'PUSH');
CREATE TYPE notification_status AS ENUM ('PENDING', 'SENT', 'FAILED', 'READ');

CREATE TABLE IF NOT EXISTS notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,
  channel     notification_channel NOT NULL,
  template    TEXT NOT NULL,
  subject     TEXT,
  body        TEXT NOT NULL,
  metadata    JSONB NOT NULL DEFAULT '{}',
  status      notification_status NOT NULL DEFAULT 'PENDING',
  error_msg   TEXT,
  sent_at     TIMESTAMPTZ,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notifications_user_id_idx   ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_status_idx    ON notifications (status) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS notifications_channel_idx   ON notifications (channel);
