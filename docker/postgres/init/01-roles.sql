-- Local development only. The postgres image runs this once, when the data
-- directory is empty (a fresh volume). Production infrastructure provisions
-- these logins itself, with real secrets, before migrating.
--   melp_app     the API's login: owns nothing, cannot bypass RLS
--   melp_ledger  the worker's ledger service: the only login that can post money
--   melp_worker  the worker's outbox relay and generic jobs: no partner data, no money
--   melp_auth    Better Auth's pool in the API: the identity tables only (ADR 0008)
--   melp_notify  the worker's notifications consumers: Action Center items only
-- Names and passwords match packages/db/test (global-setup.ts, harness.ts).
-- Safe to re-run on an existing local volume: it creates only missing logins.
DO $$
DECLARE
  login record;
BEGIN
  FOR login IN SELECT * FROM (VALUES
    ('melp_app', 'melp_app_test'),
    ('melp_ledger', 'melp_ledger_test'),
    ('melp_worker', 'melp_worker_test'),
    ('melp_auth', 'melp_auth_test'),
    ('melp_notify', 'melp_notify_test')
  ) AS l(name, password) LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = login.name) THEN
      EXECUTE format(
        'CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE',
        login.name, login.password);
    END IF;
  END LOOP;
END $$;
