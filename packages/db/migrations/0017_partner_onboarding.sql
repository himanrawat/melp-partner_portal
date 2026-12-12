CREATE TABLE "partner_application" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"draft" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"answers" jsonb,
	"track" text,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"submitted_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_application_status_values" CHECK ("partner_application"."status" IN ('draft', 'submitted', 'approved')),
	CONSTRAINT "partner_application_answers_when_submitted" CHECK (("partner_application"."status" = 'draft') = ("partner_application"."answers" IS NULL)),
	CONSTRAINT "partner_application_track_when_submitted" CHECK (("partner_application"."status" = 'draft') = ("partner_application"."track" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "partner_application" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "partner_application" ADD CONSTRAINT "partner_application_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_application" ADD CONSTRAINT "partner_application_submitted_by_auth_user_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "application_admin_reads" ON "partner_application" AS PERMISSIVE FOR SELECT TO "melp_app" USING (EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_application"."organization_id" AND m.user_id = app_current_user()
    AND m.status IN ('pending', 'active') AND m.role = 'partner_admin'));--> statement-breakpoint
CREATE POLICY "application_member_reads" ON "partner_application" AS PERMISSIVE FOR SELECT TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_member' AND "partner_application"."organization_id" = app_current_org());--> statement-breakpoint
CREATE POLICY "application_applicant_inserts" ON "partner_application" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_applicant' AND "partner_application"."organization_id" = app_current_org() AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_application"."organization_id" AND m.user_id = app_current_user()
    AND m.status IN ('pending', 'active') AND m.role = 'partner_admin') AND "partner_application"."status" = 'draft');--> statement-breakpoint
CREATE POLICY "application_applicant_updates" ON "partner_application" AS PERMISSIVE FOR UPDATE TO "melp_app" USING (current_setting('app.actor_kind', true) = 'partner_applicant' AND "partner_application"."organization_id" = app_current_org() AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_application"."organization_id" AND m.user_id = app_current_user()
    AND m.status IN ('pending', 'active') AND m.role = 'partner_admin') AND "partner_application"."status" = 'draft') WITH CHECK (current_setting('app.actor_kind', true) = 'partner_applicant' AND "partner_application"."organization_id" = app_current_org() AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_application"."organization_id" AND m.user_id = app_current_user()
    AND m.status IN ('pending', 'active') AND m.role = 'partner_admin')
        AND ("partner_application"."status" IN ('draft', 'submitted') OR ("partner_application"."status" = 'approved' AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_application"."organization_id" AND m.user_id = app_current_user()
    AND m.status = 'active' AND m.role = 'partner_admin'))));--> statement-breakpoint
CREATE POLICY "application_signup_inserts" ON "partner_application" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_signup' AND "partner_application"."status" = 'draft' AND EXISTS (
  SELECT 1 FROM organization_membership m
  WHERE m.organization_id = "partner_application"."organization_id" AND m.user_id = app_current_user()
    AND m.status IN ('pending', 'active') AND m.role = 'partner_admin'));--> statement-breakpoint
CREATE POLICY "application_staff_all" ON "partner_application" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');