-- Hand-edited: the Phase 0 deal_registration fixture held test rows only.
-- Clear them before the real, required columns arrive. TRUNCATE, not DELETE:
-- the table forces row-level security and the owner has no policy on it.
TRUNCATE "deal_registration";--> statement-breakpoint
CREATE TABLE "rule_correction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"rule_version_id" uuid NOT NULL,
	"reason_code" text NOT NULL,
	"status" text DEFAULT 'proposed' NOT NULL,
	"proposed_by" uuid NOT NULL,
	"decided_by" uuid,
	"before" jsonb,
	"after" jsonb,
	"proposed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "rule_correction_target_type" CHECK ("rule_correction"."target_type" IN ('deal_protection')),
	CONSTRAINT "rule_correction_reason_code" CHECK ("rule_correction"."reason_code" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "rule_correction_status" CHECK ("rule_correction"."status" IN ('proposed', 'applied', 'rejected')),
	CONSTRAINT "rule_correction_second_person" CHECK ("rule_correction"."decided_by" IS NULL OR "rule_correction"."decided_by" <> "rule_correction"."proposed_by"),
	CONSTRAINT "rule_correction_decided" CHECK (("rule_correction"."status" = 'proposed') = ("rule_correction"."decided_by" IS NULL AND "rule_correction"."decided_at" IS NULL)
        AND ("rule_correction"."status" = 'applied') = ("rule_correction"."before" IS NOT NULL AND "rule_correction"."after" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "rule_correction" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "deal_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"deal_registration_id" uuid,
	"referral_id" uuid,
	"event" text NOT NULL,
	"actor_kind" text NOT NULL,
	"actor_user_id" uuid,
	"staff_actor_id" uuid,
	"note" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deal_activity_one_record" CHECK (("deal_activity"."deal_registration_id" IS NULL) <> ("deal_activity"."referral_id" IS NULL)),
	CONSTRAINT "deal_activity_event_values" CHECK ("deal_activity"."event" IN ('submitted', 'info_requested', 'info_added', 'review_started', 'accepted', 'rejected',
        'conflict_found', 'extension_requested', 'extension_granted', 'extension_denied', 'workspace_created',
        'protection_expired', 'note')),
	CONSTRAINT "deal_activity_actor" CHECK (("deal_activity"."actor_kind" = 'partner' AND "deal_activity"."actor_user_id" IS NOT NULL AND "deal_activity"."staff_actor_id" IS NULL)
        OR ("deal_activity"."actor_kind" = 'melp' AND "deal_activity"."actor_user_id" IS NULL AND "deal_activity"."staff_actor_id" IS NOT NULL)
        OR ("deal_activity"."actor_kind" = 'system' AND "deal_activity"."actor_user_id" IS NULL AND "deal_activity"."staff_actor_id" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "deal_activity" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "deal_decision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"deal_registration_id" uuid,
	"referral_id" uuid,
	"decision" text NOT NULL,
	"reason" text,
	"note" text,
	"staff_actor_id" uuid NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deal_decision_one_record" CHECK (("deal_decision"."deal_registration_id" IS NULL) <> ("deal_decision"."referral_id" IS NULL)),
	CONSTRAINT "deal_decision_values" CHECK ("deal_decision"."decision" IN ('accepted', 'rejected', 'conflict')),
	CONSTRAINT "deal_decision_reason_values" CHECK ("deal_decision"."reason" IS NULL OR "deal_decision"."reason" IN ('duplicate_registration', 'existing_customer', 'other_partner_owns', 'outside_track', 'missing_information', 'not_permitted', 'other')),
	CONSTRAINT "deal_decision_reason_when_refused" CHECK (("deal_decision"."decision" = 'accepted') = ("deal_decision"."reason" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "deal_decision" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "deal_favorite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"deal_registration_id" uuid,
	"referral_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deal_favorite_user_deal" UNIQUE("user_id","deal_registration_id"),
	CONSTRAINT "deal_favorite_user_referral" UNIQUE("user_id","referral_id"),
	CONSTRAINT "deal_favorite_one_record" CHECK (("deal_favorite"."deal_registration_id" IS NULL) <> ("deal_favorite"."referral_id" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "deal_favorite" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "deal_protection" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"deal_registration_id" uuid NOT NULL,
	"customer_key" text NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"extension_days" integer NOT NULL,
	"extensions_allowed" integer NOT NULL,
	"extensions_used" integer DEFAULT 0 NOT NULL,
	"policy_version_id" uuid NOT NULL,
	"staff_actor_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deal_protection_one_per_deal" UNIQUE("deal_registration_id"),
	CONSTRAINT "deal_protection_state_values" CHECK ("deal_protection"."state" IN ('active', 'released')),
	CONSTRAINT "deal_protection_period" CHECK ("deal_protection"."ends_at" > "deal_protection"."starts_at"),
	CONSTRAINT "deal_protection_extensions" CHECK ("deal_protection"."extension_days" > 0 AND "deal_protection"."extensions_allowed" >= 0 AND "deal_protection"."extensions_used" BETWEEN 0 AND "deal_protection"."extensions_allowed")
);
--> statement-breakpoint
ALTER TABLE "deal_protection" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "referral" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"customer_name" text NOT NULL,
	"customer_website" text,
	"customer_country" text NOT NULL,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"contact_title" text,
	"notes" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "referral_status_values" CHECK ("referral"."status" IN ('submitted', 'info_requested', 'in_review', 'accepted', 'rejected', 'conflict', 'won', 'lost'))
);
--> statement-breakpoint
ALTER TABLE "referral" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "workspace_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"deal_registration_id" uuid NOT NULL,
	"state" text DEFAULT 'creating' NOT NULL,
	"url" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_link_one_per_deal" UNIQUE("deal_registration_id"),
	CONSTRAINT "workspace_link_state_values" CHECK ("workspace_link"."state" IN ('creating', 'ready', 'failed')),
	CONSTRAINT "workspace_link_ready_url" CHECK ("workspace_link"."state" <> 'ready' OR "workspace_link"."url" ~ '^https://')
);
--> statement-breakpoint
ALTER TABLE "workspace_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "action_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"type" text NOT NULL,
	"kind" text NOT NULL,
	"owner" jsonb NOT NULL,
	"params" jsonb NOT NULL,
	"due_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"subject" text NOT NULL,
	"source_event_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "action_item_kind_values" CHECK ("action_item"."kind" IN ('required', 'waiting', 'recommended')),
	CONSTRAINT "action_item_type_format" CHECK ("action_item"."type" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$')
);
--> statement-breakpoint
ALTER TABLE "action_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rule_set" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rule_version" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_event" ALTER COLUMN "organization_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_event" ADD COLUMN "staff_actor_id" uuid;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "status" text DEFAULT 'submitted' NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "customer_website" text;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "customer_country" text NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "customer_key" text GENERATED ALWAYS AS (lower(coalesce(regexp_replace(substring("deal_registration"."customer_website" from '^https://([^/:?#]+)'), '^www\.', ''), btrim("deal_registration"."customer_name"))) || '|' || "deal_registration"."customer_country") STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "contact_name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "contact_email" text NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "contact_title" text;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "title" text NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "description" text NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "seats" integer;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "expected_close_on" date;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "review_due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "review_policy_version_id" uuid;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "review_calendar_version_id" uuid;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "created_by" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "rule_correction" ADD CONSTRAINT "rule_correction_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_correction" ADD CONSTRAINT "rule_correction_rule_version_id_rule_version_id_fk" FOREIGN KEY ("rule_version_id") REFERENCES "public"."rule_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_activity" ADD CONSTRAINT "deal_activity_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_activity" ADD CONSTRAINT "deal_activity_deal_registration_id_deal_registration_id_fk" FOREIGN KEY ("deal_registration_id") REFERENCES "public"."deal_registration"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_activity" ADD CONSTRAINT "deal_activity_referral_id_referral_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referral"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_decision" ADD CONSTRAINT "deal_decision_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_decision" ADD CONSTRAINT "deal_decision_deal_registration_id_deal_registration_id_fk" FOREIGN KEY ("deal_registration_id") REFERENCES "public"."deal_registration"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_decision" ADD CONSTRAINT "deal_decision_referral_id_referral_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referral"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_favorite" ADD CONSTRAINT "deal_favorite_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_favorite" ADD CONSTRAINT "deal_favorite_deal_registration_id_deal_registration_id_fk" FOREIGN KEY ("deal_registration_id") REFERENCES "public"."deal_registration"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_favorite" ADD CONSTRAINT "deal_favorite_referral_id_referral_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referral"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_protection" ADD CONSTRAINT "deal_protection_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_protection" ADD CONSTRAINT "deal_protection_deal_registration_id_deal_registration_id_fk" FOREIGN KEY ("deal_registration_id") REFERENCES "public"."deal_registration"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_protection" ADD CONSTRAINT "deal_protection_policy_version_id_rule_version_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."rule_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral" ADD CONSTRAINT "referral_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_link" ADD CONSTRAINT "workspace_link_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_link" ADD CONSTRAINT "workspace_link_deal_registration_id_deal_registration_id_fk" FOREIGN KEY ("deal_registration_id") REFERENCES "public"."deal_registration"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_item" ADD CONSTRAINT "action_item_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deal_activity_deal" ON "deal_activity" USING btree ("deal_registration_id","occurred_at");--> statement-breakpoint
CREATE INDEX "deal_activity_referral" ON "deal_activity" USING btree ("referral_id","occurred_at");--> statement-breakpoint
CREATE INDEX "referral_org_updated" ON "referral" USING btree ("organization_id","updated_at");--> statement-breakpoint
CREATE INDEX "action_item_open" ON "action_item" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "action_item_one_open_per_subject" ON "action_item" USING btree ("organization_id","type","subject") WHERE "action_item"."resolved_at" IS NULL;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD CONSTRAINT "deal_registration_review_policy_version_id_rule_version_id_fk" FOREIGN KEY ("review_policy_version_id") REFERENCES "public"."rule_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_registration" ADD CONSTRAINT "deal_registration_review_calendar_version_id_rule_version_id_fk" FOREIGN KEY ("review_calendar_version_id") REFERENCES "public"."rule_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deal_registration_org_updated" ON "deal_registration" USING btree ("organization_id","updated_at");--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_organization_unless_staff" CHECK ("audit_event"."organization_id" IS NOT NULL OR "audit_event"."actor_kind" = 'staff_token');--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_staff_actor_only_for_staff" CHECK ("audit_event"."staff_actor_id" IS NULL OR "audit_event"."actor_kind" = 'staff_token');--> statement-breakpoint
ALTER TABLE "deal_registration" ADD CONSTRAINT "deal_registration_status_values" CHECK ("deal_registration"."status" IN ('submitted', 'info_requested', 'in_review', 'accepted', 'rejected', 'conflict', 'expired', 'won', 'lost'));--> statement-breakpoint
ALTER TABLE "deal_registration" ADD CONSTRAINT "deal_registration_seats_positive" CHECK ("deal_registration"."seats" IS NULL OR "deal_registration"."seats" > 0);--> statement-breakpoint
ALTER TABLE "deal_registration" ADD CONSTRAINT "deal_registration_review_rules" CHECK (("deal_registration"."review_due_at" IS NULL) = ("deal_registration"."review_policy_version_id" IS NULL) AND ("deal_registration"."review_due_at" IS NULL) = ("deal_registration"."review_calendar_version_id" IS NULL));--> statement-breakpoint
DROP POLICY "tenant_isolation" ON "deal_registration" CASCADE;--> statement-breakpoint
CREATE POLICY "rule_approval_staff_all" ON "rule_approval" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "rule_set_app_reads" ON "rule_set" AS PERMISSIVE FOR SELECT TO "melp_app" USING (true);--> statement-breakpoint
CREATE POLICY "rule_set_staff_writes" ON "rule_set" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "rule_version_app_reads_approved" ON "rule_version" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("rule_version"."status" IN ('approved', 'withdrawn'));--> statement-breakpoint
CREATE POLICY "rule_version_staff_all" ON "rule_version" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "block_notify_inserts" ON "outbox_consumer_block" AS PERMISSIVE FOR INSERT TO "melp_notify" WITH CHECK ("outbox_consumer_block"."consumer" LIKE 'notifications.%');--> statement-breakpoint
CREATE POLICY "block_notify_reads" ON "outbox_consumer_block" AS PERMISSIVE FOR SELECT TO "melp_notify" USING ("outbox_consumer_block"."consumer" LIKE 'notifications.%');--> statement-breakpoint
CREATE POLICY "outbox_notify_reads" ON "outbox_event" AS PERMISSIVE FOR SELECT TO "melp_notify" USING (true);--> statement-breakpoint
CREATE POLICY "receipt_notify_inserts" ON "outbox_receipt" AS PERMISSIVE FOR INSERT TO "melp_notify" WITH CHECK ("outbox_receipt"."consumer" LIKE 'notifications.%');--> statement-breakpoint
CREATE POLICY "receipt_notify_reads" ON "outbox_receipt" AS PERMISSIVE FOR SELECT TO "melp_notify" USING ("outbox_receipt"."consumer" LIKE 'notifications.%');--> statement-breakpoint
CREATE POLICY "deal_member_reads" ON "deal_registration" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "deal_registration"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "deal_member_registers" ON "deal_registration" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_member' AND "deal_registration"."organization_id" = app_current_org() AND "deal_registration"."created_by" = app_current_user() AND "deal_registration"."status" = 'submitted');--> statement-breakpoint
CREATE POLICY "deal_staff_all" ON "deal_registration" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "rule_correction_staff_all" ON "rule_correction" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "deal_activity_member_reads" ON "deal_activity" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "deal_activity"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "deal_activity_member_writes" ON "deal_activity" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_member' AND "deal_activity"."organization_id" = app_current_org() AND "deal_activity"."actor_kind" = 'partner' AND "deal_activity"."actor_user_id" = app_current_user());--> statement-breakpoint
CREATE POLICY "deal_activity_staff_all" ON "deal_activity" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "deal_decision_member_reads" ON "deal_decision" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "deal_decision"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "deal_decision_staff_all" ON "deal_decision" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "deal_favorite_own" ON "deal_favorite" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "deal_favorite"."organization_id" = app_current_org() AND "deal_favorite"."user_id" = app_current_user()) WITH CHECK (current_setting('app.actor_kind', true) = 'partner_member' AND "deal_favorite"."organization_id" = app_current_org() AND "deal_favorite"."user_id" = app_current_user());--> statement-breakpoint
CREATE POLICY "deal_protection_member_reads" ON "deal_protection" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "deal_protection"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "deal_protection_staff_all" ON "deal_protection" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "referral_member_reads" ON "referral" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "referral"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "referral_member_registers" ON "referral" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_member' AND "referral"."organization_id" = app_current_org() AND "referral"."created_by" = app_current_user() AND "referral"."status" = 'submitted');--> statement-breakpoint
CREATE POLICY "referral_staff_all" ON "referral" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "workspace_link_member_reads" ON "workspace_link" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "workspace_link"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "workspace_link_staff_all" ON "workspace_link" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "action_item_member_reads" ON "action_item" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "action_item"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "action_item_notify_all" ON "action_item" AS PERMISSIVE FOR ALL TO "melp_notify" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "application_notify_reads_approved" ON "partner_application" AS PERMISSIVE FOR SELECT TO "melp_notify" USING ("partner_application"."status" = 'approved');--> statement-breakpoint
ALTER POLICY "outbox_app_inserts" ON "outbox_event" TO melp_app WITH CHECK ("outbox_event"."organization_id" = app_current_org() OR current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
ALTER TABLE "referral" ADD COLUMN "customer_key" text GENERATED ALWAYS AS (lower(coalesce(regexp_replace(substring("referral"."customer_website" from '^https://([^/:?#]+)'), '^www\.', ''), btrim("referral"."customer_name"))) || '|' || "referral"."customer_country") STORED NOT NULL;
