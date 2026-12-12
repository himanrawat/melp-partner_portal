-- Edited by hand: existing organizations get a slug from their name (oldest first) before the column becomes required.
ALTER TABLE "organization" ADD COLUMN "slug" text DEFAULT '';--> statement-breakpoint
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id, name FROM organization ORDER BY created_at, id LOOP
    UPDATE organization SET slug = app_next_slug(r.name) WHERE id = r.id;
  END LOOP;
END $$;--> statement-breakpoint
ALTER TABLE "organization" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD CONSTRAINT "organization_slug_unique" UNIQUE("slug");--> statement-breakpoint
ALTER TABLE "organization" ADD CONSTRAINT "organization_slug_format" CHECK ("organization"."slug" ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$');--> statement-breakpoint
CREATE POLICY "auth_user_app_admin_reads_requests" ON "auth_user" AS PERMISSIVE FOR SELECT TO "melp_app" USING (app_is_partner_admin(app_current_org()) AND "auth_user"."id" IN (SELECT m.user_id FROM organization_membership m
        WHERE m.organization_id = app_current_org() AND m.status = 'pending'));--> statement-breakpoint
CREATE POLICY "membership_signup_joins" ON "organization_membership" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_signup' AND "organization_membership"."user_id" = app_current_user() AND "organization_membership"."status" = 'pending'
        AND "organization_membership"."role" <> 'partner_admin'
        AND app_org_allows_members("organization_membership"."organization_id"));--> statement-breakpoint
CREATE POLICY "membership_admin_reads" ON "organization_membership" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "organization_membership"."organization_id" = app_current_org() AND app_is_partner_admin(app_current_org()));--> statement-breakpoint
CREATE POLICY "membership_admin_updates" ON "organization_membership" AS PERMISSIVE FOR UPDATE TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "organization_membership"."organization_id" = app_current_org() AND app_is_partner_admin(app_current_org()) AND "organization_membership"."role" <> 'partner_admin') WITH CHECK (current_setting('app.actor_kind', true) = 'partner_member' AND "organization_membership"."organization_id" = app_current_org() AND app_is_partner_admin(app_current_org()) AND "organization_membership"."role" <> 'partner_admin');--> statement-breakpoint
CREATE POLICY "membership_admin_adds" ON "organization_membership" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_member' AND "organization_membership"."organization_id" = app_current_org() AND app_is_partner_admin(app_current_org())
        AND "organization_membership"."role" <> 'partner_admin' AND "organization_membership"."status" = 'active'
        AND app_org_allows_members("organization_membership"."organization_id"));--> statement-breakpoint
CREATE POLICY "organization_signup_reads_open" ON "organization" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_signup' AND "organization"."allow_members" = true);--> statement-breakpoint
ALTER POLICY "organization_app_reads_member_orgs" ON "organization" TO melp_app USING ("organization"."id" IN (SELECT m.organization_id FROM organization_membership m
        WHERE m.user_id = app_current_user() AND m.status IN ('pending', 'active')));