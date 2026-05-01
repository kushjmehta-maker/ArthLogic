-- Arthlogic Phase 1 — create one database per service
-- All services connect with the same shared user 'arthlogic_app'.
-- In production each service should have its own Postgres user/role per
-- principle of least privilege; single user is acceptable for local dev.

CREATE DATABASE arthlogic_auth;
CREATE DATABASE arthlogic_user;
CREATE DATABASE arthlogic_strategy;
CREATE DATABASE arthlogic_risk;
CREATE DATABASE arthlogic_order;
CREATE DATABASE arthlogic_broker;
CREATE DATABASE arthlogic_portfolio;
CREATE DATABASE arthlogic_notification;
CREATE DATABASE arthlogic_billing;

-- Grant all privileges to the app user on each database
GRANT ALL PRIVILEGES ON DATABASE arthlogic_auth TO arthlogic_app;
GRANT ALL PRIVILEGES ON DATABASE arthlogic_user TO arthlogic_app;
GRANT ALL PRIVILEGES ON DATABASE arthlogic_strategy TO arthlogic_app;
GRANT ALL PRIVILEGES ON DATABASE arthlogic_risk TO arthlogic_app;
GRANT ALL PRIVILEGES ON DATABASE arthlogic_order TO arthlogic_app;
GRANT ALL PRIVILEGES ON DATABASE arthlogic_broker TO arthlogic_app;
GRANT ALL PRIVILEGES ON DATABASE arthlogic_portfolio TO arthlogic_app;
GRANT ALL PRIVILEGES ON DATABASE arthlogic_notification TO arthlogic_app;
GRANT ALL PRIVILEGES ON DATABASE arthlogic_billing TO arthlogic_app;
