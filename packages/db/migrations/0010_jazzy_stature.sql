CREATE TABLE "calculation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"source_event" text NOT NULL,
	"lock_event" text NOT NULL,
	"locked_at" timestamp with time zone NOT NULL,
	"inputs" jsonb NOT NULL,
	"steps" jsonb NOT NULL,
	"result_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"created_by" uuid NOT NULL,
	CONSTRAINT "calculation_source_event_unique" UNIQUE("source_event"),
	CONSTRAINT "calculation_currency_check" CHECK ("calculation"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "calculation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "calculation_rule" (
	"calculation_id" uuid NOT NULL,
	"rule_version_id" uuid NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "calculation_rule_calculation_id_rule_version_id_role_unique" UNIQUE("calculation_id","rule_version_id","role")
);
--> statement-breakpoint
ALTER TABLE "calculation_rule" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "rule_approval" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_version_id" uuid NOT NULL,
	"approver_id" uuid NOT NULL,
	"decision" text NOT NULL,
	"reason_code" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rule_approval_decision_check" CHECK ("rule_approval"."decision" IN ('approved', 'rejected', 'withdrawn')),
	CONSTRAINT "rule_approval_reason_code_check" CHECK ("rule_approval"."reason_code" ~ '^[a-z][a-z0-9_]*$')
);
--> statement-breakpoint
ALTER TABLE "rule_approval" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "audit_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"reason_code" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_action_format" CHECK ("audit_event"."action" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
	CONSTRAINT "audit_target_type_format" CHECK ("audit_event"."target_type" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "audit_reason_code_format" CHECK ("audit_event"."reason_code" IS NULL OR "audit_event"."reason_code" ~ '^[a-z][a-z0-9_]*$')
);
--> statement-breakpoint
ALTER TABLE "audit_event" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "calculation" ADD CONSTRAINT "calculation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calculation_rule" ADD CONSTRAINT "calculation_rule_calculation_id_calculation_id_fk" FOREIGN KEY ("calculation_id") REFERENCES "public"."calculation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calculation_rule" ADD CONSTRAINT "calculation_rule_rule_version_id_rule_version_id_fk" FOREIGN KEY ("rule_version_id") REFERENCES "public"."rule_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_approval" ADD CONSTRAINT "rule_approval_rule_version_id_rule_version_id_fk" FOREIGN KEY ("rule_version_id") REFERENCES "public"."rule_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_actor_user_id_auth_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."auth_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "calculation_partner_reads_own" ON "calculation" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("calculation"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "calculation_partner_inserts_own" ON "calculation" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK ("calculation"."organization_id" = app_current_org() AND "calculation"."created_by" = app_current_user());--> statement-breakpoint
CREATE POLICY "calculation_rule_partner_reads_own" ON "calculation_rule" AS PERMISSIVE FOR SELECT TO "melp_app" USING (EXISTS (SELECT 1 FROM calculation c WHERE c.id = "calculation_rule"."calculation_id" AND c.organization_id = app_current_org()));--> statement-breakpoint
CREATE POLICY "calculation_rule_partner_inserts_own" ON "calculation_rule" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (EXISTS (SELECT 1 FROM calculation c WHERE c.id = "calculation_rule"."calculation_id" AND c.organization_id = app_current_org()));--> statement-breakpoint
CREATE POLICY "audit_partner_inserts_own" ON "audit_event" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK ("audit_event"."organization_id" = app_current_org() AND "audit_event"."actor_user_id" = app_current_user());--> statement-breakpoint
CREATE POLICY "audit_partner_admin_reads_own" ON "audit_event" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("audit_event"."organization_id" = app_current_org() AND EXISTS (
        SELECT 1 FROM organization_membership m
        WHERE m.organization_id = "audit_event"."organization_id" AND m.user_id = app_current_user()
          AND m.status = 'active' AND m.role = 'partner_admin'));