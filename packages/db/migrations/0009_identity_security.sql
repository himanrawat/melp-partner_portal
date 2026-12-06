-- Hand-written (ADR 0008): what Drizzle cannot declare for the identity tables.
-- FORCE RLS: policies apply to the table owner too.
ALTER TABLE "auth_user" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "auth_session" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity_link" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "auth_verification" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "organization_membership" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- melp_auth (Better Auth's pool) works on its four tables and nothing else.
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_user, auth_session, identity_link, auth_verification TO melp_auth;
--> statement-breakpoint
-- melp_app reads the signed-in user's own profile (never the password, which
-- lives in identity_link, where melp_app has no access).
GRANT SELECT (id, name, email, approval_status) ON auth_user TO melp_app;
--> statement-breakpoint
-- ...reads its own sessions and changes only which organization they act for.
GRANT SELECT (id, user_id, active_organization_id) ON auth_session TO melp_app;
--> statement-breakpoint
GRANT UPDATE (active_organization_id) ON auth_session TO melp_app;
--> statement-breakpoint
-- ...and reads its own memberships. Memberships are created by a Melp admin.
GRANT SELECT ON organization_membership TO melp_app;
