-- Database logins (created by the test harness / infrastructure, because
-- roles are cluster-wide and need passwords from the environment):
--   melp_app     the internet-facing API. Owns nothing; cannot bypass RLS.
--   melp_ledger  the worker's ledger posting service. The only role that can
--                post money (003_ledger.sql).
-- Table owners and superusers bypass row-level security; neither login can.
--
-- Scope of these guarantees: app.org_id and actor identities are set by the
-- API. RLS therefore protects against application bugs (a missing filter, a
-- guessed ID), not against a fully compromised API process. Money is further
-- protected by keeping posting rights out of the API's role entirely.

CREATE TABLE organization (
  id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL
);

-- The current organization for this transaction, or NULL if none was set.
-- Set it with: SELECT set_config('app.org_id', '<uuid>', true)  -- true = transaction-local
CREATE FUNCTION app_current_org() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.org_id', true), '')::uuid $$;

-- Partners see only their own organization. Melp staff policies are added
-- with the permission model.
ALTER TABLE organization ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_reads_self ON organization FOR SELECT
  USING (id = app_current_org());

-- A representative partner-owned table.
CREATE TABLE deal_registration (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization (id),
  customer_name   text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE deal_registration ENABLE ROW LEVEL SECURITY;
ALTER TABLE deal_registration FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON deal_registration
  USING (organization_id = app_current_org())
  WITH CHECK (organization_id = app_current_org());

GRANT SELECT ON organization TO melp_app, melp_ledger;
GRANT SELECT, INSERT, UPDATE ON deal_registration TO melp_app;
