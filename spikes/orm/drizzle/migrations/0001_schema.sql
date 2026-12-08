CREATE TABLE "deal_registration" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"customer_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "deal_registration" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "journal_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_event" text NOT NULL,
	"posted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "journal_entry_source_event_unique" UNIQUE("source_event")
);
--> statement-breakpoint
ALTER TABLE "journal_entry" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ledger_account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid,
	"currency" char(3) NOT NULL,
	"code" text NOT NULL,
	CONSTRAINT "ledger_account_id_currency_unique" UNIQUE("id","currency"),
	CONSTRAINT "ledger_account_currency_check" CHECK ("ledger_account"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "ledger_account" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "organization" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "posting" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"journal_entry_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	CONSTRAINT "posting_amount_minor_check" CHECK ("posting"."amount_minor" <> 0)
);
--> statement-breakpoint
ALTER TABLE "posting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "rule_set" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"scope_level" text NOT NULL,
	"scope_key" text NOT NULL,
	CONSTRAINT "rule_set_kind_scope_level_scope_key_unique" UNIQUE("kind","scope_level","scope_key"),
	CONSTRAINT "rule_set_scope_level_check" CHECK ("rule_set"."scope_level" IN ('program', 'track', 'tier', 'partner', 'deal'))
);
--> statement-breakpoint
CREATE TABLE "rule_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_set_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" text NOT NULL,
	"effective" "tstzrange",
	"schema_version" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"created_by" uuid NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	CONSTRAINT "rule_version_rule_set_id_version_unique" UNIQUE("rule_set_id","version"),
	CONSTRAINT "rule_version_status_check" CHECK ("rule_version"."status" IN ('draft', 'in_review', 'approved', 'rejected', 'withdrawn')),
	CONSTRAINT "approver_is_not_author" CHECK ("rule_version"."approved_by" IS NULL OR "rule_version"."approved_by" <> "rule_version"."created_by"),
	CONSTRAINT "approved_is_complete" CHECK ("rule_version"."status" NOT IN ('approved', 'withdrawn') OR ("rule_version"."approved_by" IS NOT NULL AND "rule_version"."approved_at" IS NOT NULL AND "rule_version"."effective" IS NOT NULL)),
	CONSTRAINT "effective_is_half_open" CHECK ("rule_version"."effective" IS NULL OR (lower_inc("rule_version"."effective") AND NOT upper_inc("rule_version"."effective") AND NOT lower_inf("rule_version"."effective"))),
	CONSTRAINT "no_backdating" CHECK ("rule_version"."status" <> 'approved' OR lower("rule_version"."effective") >= "rule_version"."approved_at")
);
--> statement-breakpoint
ALTER TABLE "deal_registration" ADD CONSTRAINT "deal_registration_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_account" ADD CONSTRAINT "ledger_account_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posting" ADD CONSTRAINT "posting_journal_entry_id_journal_entry_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entry"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posting" ADD CONSTRAINT "posting_account_id_currency_ledger_account_id_currency_fk" FOREIGN KEY ("account_id","currency") REFERENCES "public"."ledger_account"("id","currency") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_version" ADD CONSTRAINT "rule_version_rule_set_id_rule_set_id_fk" FOREIGN KEY ("rule_set_id") REFERENCES "public"."rule_set"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "posting_journal_idx" ON "posting" USING btree ("journal_entry_id");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "deal_registration" AS PERMISSIVE FOR ALL TO public USING ("deal_registration"."organization_id" = app_current_org()) WITH CHECK ("deal_registration"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "partner_reads_own_journals" ON "journal_entry" AS PERMISSIVE FOR SELECT TO "melp_app" USING (EXISTS (
        SELECT 1 FROM public.posting p JOIN public.ledger_account a ON a.id = p.account_id
        WHERE p.journal_entry_id = "journal_entry"."id" AND a.organization_id = app_current_org()));--> statement-breakpoint
CREATE POLICY "ledger_service_reads_journals" ON "journal_entry" AS PERMISSIVE FOR SELECT TO "melp_ledger" USING (true);--> statement-breakpoint
CREATE POLICY "ledger_service_posts_journals" ON "journal_entry" AS PERMISSIVE FOR INSERT TO "melp_ledger" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "partner_reads_own_accounts" ON "ledger_account" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("ledger_account"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "ledger_service_all_accounts" ON "ledger_account" AS PERMISSIVE FOR SELECT TO "melp_ledger" USING (true);--> statement-breakpoint
CREATE POLICY "organization_reads_self" ON "organization" AS PERMISSIVE FOR SELECT TO public USING ("organization"."id" = app_current_org());--> statement-breakpoint
CREATE POLICY "partner_reads_own_postings" ON "posting" AS PERMISSIVE FOR SELECT TO "melp_app" USING (EXISTS (
        SELECT 1 FROM public.ledger_account a
        WHERE a.id = "posting"."account_id" AND a.organization_id = app_current_org()));--> statement-breakpoint
CREATE POLICY "ledger_service_reads_postings" ON "posting" AS PERMISSIVE FOR SELECT TO "melp_ledger" USING (true);--> statement-breakpoint
CREATE POLICY "ledger_service_posts" ON "posting" AS PERMISSIVE FOR INSERT TO "melp_ledger" WITH CHECK (true);