-- Phase 10: Admin BFF schema
-- admin_audit_log: immutable record of all admin actions
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id    UUID NOT NULL,
  action      TEXT NOT NULL,  -- USER_STATUS_CHANGE, KILL_SWITCH_TOGGLE, ORDER_CANCEL, etc.
  target_type TEXT NOT NULL,  -- USER, ORDER, STRATEGY, SYSTEM
  target_id   TEXT,
  details     JSONB NOT NULL DEFAULT '{}',
  ip_address  INET,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_log_admin_idx  ON admin_audit_log (admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_target_idx ON admin_audit_log (target_type, target_id);
CREATE INDEX IF NOT EXISTS audit_log_action_idx ON admin_audit_log (action, created_at DESC);
