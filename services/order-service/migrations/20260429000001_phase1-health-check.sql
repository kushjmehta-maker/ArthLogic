-- Phase 1 initial migration — health check table
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS _health_check (
  id   SERIAL PRIMARY KEY,
  ok   BOOLEAN NOT NULL DEFAULT true,
  at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO _health_check (ok) VALUES (true);
