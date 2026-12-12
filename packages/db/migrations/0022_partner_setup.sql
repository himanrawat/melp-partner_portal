CREATE TABLE "partner_agreement" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"version" text NOT NULL,
	"legal_name" text NOT NULL,
	"address" text NOT NULL,
	"city" text NOT NULL,
	"postal_code" text NOT NULL,
	"signer_name" text NOT NULL,
	"signer_title" text NOT NULL,
	"accepted_by" uuid,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "partner_agreement" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "partner_payout" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"tax_id" text,
	"account_holder" text,
	"account" text,
	"bank_code" text,
	"submitted_at" timestamp with time zone,
	"submitted_by" uuid,
	"decided_at" timestamp with time zone,
	"reason" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_payout_status_values" CHECK ("partner_payout"."status" IN ('deferred', 'in_review', 'verified', 'rejected')),
	CONSTRAINT "partner_payout_details_when_sent" CHECK (("partner_payout"."status" = 'deferred') = ("partner_payout"."account" IS NULL)
      AND ("partner_payout"."account" IS NULL) = ("partner_payout"."tax_id" IS NULL) AND ("partner_payout"."account" IS NULL) = ("partner_payout"."account_holder" IS NULL)
      AND ("partner_payout"."account" IS NULL) = ("partner_payout"."bank_code" IS NULL)),
	CONSTRAINT "partner_payout_reason_when_rejected" CHECK (("partner_payout"."status" = 'rejected') = ("partner_payout"."reason" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "partner_payout" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "partner_agreement" ADD CONSTRAINT "partner_agreement_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_agreement" ADD CONSTRAINT "partner_agreement_accepted_by_auth_user_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_payout" ADD CONSTRAINT "partner_payout_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_payout" ADD CONSTRAINT "partner_payout_submitted_by_auth_user_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "agreement_member_reads" ON "partner_agreement" AS PERMISSIVE FOR SELECT TO "melp_app" USING ((current_setting('app.actor_kind', true) = 'partner_member' AND "partner_agreement"."organization_id" = app_current_org()) OR EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_agreement"."organization_id" AND m.user_id = app_current_user()
    AND m.status = 'active' AND m.role = 'partner_admin'));--> statement-breakpoint
CREATE POLICY "agreement_admin_accepts" ON "partner_agreement" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_applicant' AND "partner_agreement"."organization_id" = app_current_org() AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_agreement"."organization_id" AND m.user_id = app_current_user()
    AND m.status = 'active' AND m.role = 'partner_admin'));--> statement-breakpoint
CREATE POLICY "agreement_staff_all" ON "partner_agreement" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "payout_manager_reads" ON "partner_payout" AS PERMISSIVE FOR SELECT TO "melp_app" USING ((current_setting('app.actor_kind', true) = 'partner_applicant' OR current_setting('app.actor_kind', true) = 'partner_member') AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_payout"."organization_id" AND m.user_id = app_current_user()
    AND m.status = 'active' AND m.role IN ('partner_admin', 'partner_finance')));--> statement-breakpoint
CREATE POLICY "payout_manager_inserts" ON "partner_payout" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK ((current_setting('app.actor_kind', true) = 'partner_applicant' OR current_setting('app.actor_kind', true) = 'partner_member') AND "partner_payout"."organization_id" = app_current_org() AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_payout"."organization_id" AND m.user_id = app_current_user()
    AND m.status = 'active' AND m.role IN ('partner_admin', 'partner_finance')) AND "partner_payout"."status" IN ('deferred', 'in_review'));--> statement-breakpoint
CREATE POLICY "payout_manager_updates" ON "partner_payout" AS PERMISSIVE FOR UPDATE TO "melp_app" USING ((current_setting('app.actor_kind', true) = 'partner_applicant' OR current_setting('app.actor_kind', true) = 'partner_member') AND "partner_payout"."organization_id" = app_current_org() AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_payout"."organization_id" AND m.user_id = app_current_user()
    AND m.status = 'active' AND m.role IN ('partner_admin', 'partner_finance'))) WITH CHECK ((current_setting('app.actor_kind', true) = 'partner_applicant' OR current_setting('app.actor_kind', true) = 'partner_member') AND "partner_payout"."organization_id" = app_current_org() AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_payout"."organization_id" AND m.user_id = app_current_user()
    AND m.status = 'active' AND m.role IN ('partner_admin', 'partner_finance')) AND "partner_payout"."status" IN ('deferred', 'in_review'));--> statement-breakpoint
CREATE POLICY "payout_staff_all" ON "partner_payout" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');