-- Enable extensions in each database.
-- These are run in the default 'postgres' DB; each service migration
-- will run \c <db> and CREATE EXTENSION IF NOT EXISTS as part of its own migration.

-- Enable pgcrypto for UUID generation in the default db
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";
