-- Custom SQL migration file, put your code below! --
-- Application roles are data, separate from database logins. No commercial rule values are seeded.
INSERT INTO role (name, description) VALUES
  ('partner_admin', 'Partner organization administrator'),
  ('partner_sales', 'Partner sales member'),
  ('partner_finance', 'Partner finance member'),
  ('partner_marketing', 'Partner marketing member');
--> statement-breakpoint
INSERT INTO permission_grant (role_name, permission) VALUES
  ('partner_admin', 'audit.read');
--> statement-breakpoint
GRANT SELECT ON role, permission_grant TO melp_app;
--> statement-breakpoint
ALTER TABLE document_access_metadata FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON document_access_metadata TO melp_app;
