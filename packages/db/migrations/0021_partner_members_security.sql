-- Hand-written (ADR 0012): Melp staff may change an organization's subdomain.
-- Join requests and basic users reuse the INSERT and UPDATE (role, status)
-- grants of 0016; the policies in 0020 decide which rows each actor writes.
GRANT UPDATE (slug) ON organization TO melp_app;
--> statement-breakpoint
CREATE TRIGGER organization_assign_slug BEFORE INSERT ON organization
  FOR EACH ROW EXECUTE FUNCTION organization_assign_slug();
--> statement-breakpoint
-- The organization's admin manages its team: join requests, basic users and their roles.
INSERT INTO permission_grant (role_name, permission) VALUES ('partner_admin', 'team.manage');
