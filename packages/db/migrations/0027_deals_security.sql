-- Hand-written (B-4): what Drizzle cannot declare for deals, referrals,
-- commercial rules and Action Center items. The policies in 0026 decide which
-- rows each actor reaches; these grants decide which columns.
ALTER TABLE "deal_activity" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "deal_decision" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "deal_favorite" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "deal_protection" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "referral" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "workspace_link" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "action_item" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rule_set" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rule_version" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rule_correction" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- One compensation owner per deal (docs/PRODUCT.md): two active protections
-- never cover the same customer at the same time, whichever partner holds them.
ALTER TABLE "deal_protection" ADD CONSTRAINT "deal_protection_one_owner"
  EXCLUDE USING gist (customer_key WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (state = 'active');
--> statement-breakpoint
-- Partners register deals and referrals; only Melp staff (the policies) move
-- their status. Nothing else on a registration changes after it is sent.
REVOKE UPDATE ON deal_registration FROM melp_app;
--> statement-breakpoint
GRANT UPDATE (status, updated_at) ON deal_registration TO melp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON referral TO melp_app;
--> statement-breakpoint
GRANT UPDATE (status, updated_at) ON referral TO melp_app;
--> statement-breakpoint
-- Activity and decisions are history: added, never changed or removed.
GRANT SELECT, INSERT ON deal_activity, deal_decision TO melp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON deal_favorite TO melp_app;
--> statement-breakpoint
-- Staff create a protection on acceptance; release, extension and audited
-- corrections change only its period and terms.
GRANT SELECT, INSERT ON deal_protection TO melp_app;
--> statement-breakpoint
GRANT UPDATE (state, ends_at, extension_days, extensions_allowed, extensions_used, policy_version_id, updated_at)
  ON deal_protection TO melp_app;
--> statement-breakpoint
GRANT SELECT ON workspace_link TO melp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON rule_approval TO melp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON rule_correction TO melp_app;
--> statement-breakpoint
GRANT UPDATE (status, decided_by, decided_at, before, after) ON rule_correction TO melp_app;
--> statement-breakpoint
GRANT SELECT ON action_item TO melp_app;
--> statement-breakpoint
-- melp_notify, the notifications consumers' login: reads the event it handles,
-- writes its own receipts and permanent failures (RLS: notifications.* only)...
GRANT SELECT (id, topic, schema_version, organization_id, payload) ON outbox_event TO melp_notify;
--> statement-breakpoint
GRANT SELECT (event_id, consumer), INSERT (event_id, consumer) ON outbox_receipt TO melp_notify;
--> statement-breakpoint
GRANT SELECT (event_id, consumer), INSERT (event_id, consumer, error_type) ON outbox_consumer_block TO melp_notify;
--> statement-breakpoint
-- ...adds and resolves Action Center items (SELECT for ON CONFLICT and RETURNING)...
GRANT SELECT, INSERT ON action_item TO melp_notify;
--> statement-breakpoint
GRANT UPDATE (resolved_at) ON action_item TO melp_notify;
--> statement-breakpoint
-- ...and finds the approved partners a program or track rule change concerns.
GRANT SELECT (organization_id, status, track) ON partner_application TO melp_notify;
--> statement-breakpoint
-- Partner admins and sales reps see and register their organization's deals.
INSERT INTO permission_grant (role_name, permission) VALUES
  ('partner_admin', 'deals.read'),
  ('partner_admin', 'deals.register'),
  ('partner_sales', 'deals.read'),
  ('partner_sales', 'deals.register');
