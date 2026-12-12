-- Hand-written (ADR 0012): whether the signed-in user is an active partner
-- admin of an organization. Policies on organization_membership call it; a
-- plain subquery there would recurse into the table's own policies, so it is
-- SECURITY DEFINER and reads only the caller's own membership.
CREATE FUNCTION app_is_partner_admin(org uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM organization_membership m
      WHERE m.organization_id = org
        AND m.user_id = app_current_user()
        AND m.role = 'partner_admin'
        AND m.status = 'active'
    )
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_is_partner_admin(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_is_partner_admin(uuid) TO melp_app;
--> statement-breakpoint
-- Whether Melp allows the organization more than its first member. Membership
-- policies ask it; reading organization there directly would recurse through
-- organization's own policies, which read memberships.
CREATE FUNCTION app_org_allows_members(org uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
  AS $$ SELECT coalesce((SELECT o.allow_members FROM organization o WHERE o.id = org), false) $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_org_allows_members(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_org_allows_members(uuid) TO melp_app;
--> statement-breakpoint
-- Hand-written (ADR 0012): the next free subdomain label for an organization
-- name. Lower-case letters and digits joined by single hyphens, at most 50
-- characters; labels the platform keeps for itself, and taken ones, get a
-- numeric suffix ("abc-2"). SECURITY DEFINER so it sees every organization,
-- whoever creates one. Callers hold the advisory lock for the base label.
CREATE FUNCTION app_next_slug(org_name text) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
  AS $$
    DECLARE
      base text := trim(both '-' from left(trim(both '-' from regexp_replace(lower(org_name), '[^a-z0-9]+', '-', 'g')), 50));
      candidate text;
      n integer := 1;
    BEGIN
      IF base = '' THEN base := 'partner'; END IF;
      PERFORM pg_advisory_xact_lock(hashtext('organization_slug:' || base));
      candidate := base;
      WHILE candidate IN ('www', 'api', 'app', 'admin', 'staff', 'mail', 'portal', 'auth', 'status', 'help')
        OR EXISTS (SELECT 1 FROM organization o WHERE o.slug = candidate) LOOP
        n := n + 1;
        candidate := base || '-' || n;
      END LOOP;
      RETURN candidate;
    END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_next_slug(text) FROM PUBLIC;
--> statement-breakpoint
-- Fills an organization's slug when the insert leaves it empty.
CREATE FUNCTION organization_assign_slug() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
  AS $$
    BEGIN
      IF NEW.slug IS NULL OR NEW.slug = '' THEN
        NEW.slug := app_next_slug(NEW.name);
      END IF;
      RETURN NEW;
    END
  $$;
