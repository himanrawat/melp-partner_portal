CREATE POLICY "auth_user_app_reads_active_team" ON "auth_user" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("auth_user"."id" IN (SELECT m.user_id FROM organization_membership m
        WHERE m.organization_id = app_current_org() AND m.status = 'active'));--> statement-breakpoint
CREATE POLICY "membership_app_reads_active_team" ON "organization_membership" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("organization_membership"."organization_id" = app_current_org() AND "organization_membership"."status" = 'active' AND EXISTS (
        SELECT 1 FROM auth_session s WHERE s.user_id = app_current_user()
          AND s.active_organization_id = "organization_membership"."organization_id" AND s.expires_at > now()));--> statement-breakpoint
-- The Team page is currently open to partner admins only (UI-3 navigation).
INSERT INTO permission_grant (role_name, permission) VALUES ('partner_admin', 'team.read');--> statement-breakpoint
-- The membership policy checks the selected session has not expired.
GRANT SELECT (expires_at) ON auth_session TO melp_app;
