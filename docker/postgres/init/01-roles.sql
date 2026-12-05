-- Local development only. The postgres image runs this once, when the data
-- directory is empty (a fresh volume). Production infrastructure provisions
-- these logins itself, with real secrets, before migrating.
--   melp_app     the API's login: owns nothing, cannot bypass RLS
--   melp_ledger  the worker's ledger service: the only login that can post money
-- Names and passwords match packages/db/test (global-setup.ts, harness.ts).
CREATE ROLE melp_app LOGIN PASSWORD 'melp_app_test' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE melp_ledger LOGIN PASSWORD 'melp_ledger_test' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
