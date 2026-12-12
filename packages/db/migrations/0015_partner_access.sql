ALTER TABLE "organization_membership" DROP CONSTRAINT "organization_membership_status_values";--> statement-breakpoint
ALTER TABLE "auth_user" ADD COLUMN "must_change_password" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "email_domain" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "allow_members" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD CONSTRAINT "organization_email_domain_unique" UNIQUE("email_domain");--> statement-breakpoint
ALTER TABLE "organization_membership" ADD CONSTRAINT "organization_membership_status_values" CHECK ("organization_membership"."status" IN ('pending', 'active', 'removed'));--> statement-breakpoint
CREATE POLICY "membership_signup_inserts_own" ON "organization_membership" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_signup' AND "organization_membership"."user_id" = app_current_user() AND "organization_membership"."status" = 'pending' AND "organization_membership"."role" = 'partner_admin');--> statement-breakpoint
CREATE POLICY "membership_staff_all" ON "organization_membership" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');--> statement-breakpoint
CREATE POLICY "organization_signup_inserts" ON "organization" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK (current_setting('app.actor_kind', true) = 'partner_signup' AND "organization"."allow_members" = false);--> statement-breakpoint
CREATE POLICY "organization_staff_all" ON "organization" AS PERMISSIVE FOR ALL TO "melp_app" USING (current_setting('app.actor_kind', true) = 'melp_staff') WITH CHECK (current_setting('app.actor_kind', true) = 'melp_staff');