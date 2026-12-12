-- Hand-written (ADR 0010): grants for self sign-up and the Melp staff API.
-- The policies in 0015 decide which rows may be written: a self sign-up
-- creates one organization (members not allowed) and the person's own
-- pending membership without reading either back; Melp staff accept,
-- decline and change them.
GRANT INSERT ON organization, organization_membership TO melp_app;
--> statement-breakpoint
GRANT UPDATE (name, email_domain, allow_members) ON organization TO melp_app;
--> statement-breakpoint
GRANT UPDATE (role, status) ON organization_membership TO melp_app;
--> statement-breakpoint
-- GET /me and the API's access check read whether the person still has a temporary password.
GRANT SELECT (must_change_password) ON auth_user TO melp_app;
