CREATE TABLE "auth_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"active_organization_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "auth_session" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "auth_user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"approval_status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_user_email_unique" UNIQUE("email"),
	CONSTRAINT "auth_user_approval_status_values" CHECK ("auth_user"."approval_status" IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "auth_user" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "auth_verification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth_verification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "organization_membership" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_membership_org_user" UNIQUE("organization_id","user_id"),
	CONSTRAINT "organization_membership_role_values" CHECK ("organization_membership"."role" IN ('partner_admin', 'partner_sales', 'partner_finance', 'partner_marketing')),
	CONSTRAINT "organization_membership_status_values" CHECK ("organization_membership"."status" IN ('active', 'removed'))
);
--> statement-breakpoint
ALTER TABLE "organization_membership" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "auth_session" ADD CONSTRAINT "auth_session_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_session" ADD CONSTRAINT "auth_session_active_organization_id_organization_id_fk" FOREIGN KEY ("active_organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity_link" ADD CONSTRAINT "identity_link_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_membership" ADD CONSTRAINT "organization_membership_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_membership" ADD CONSTRAINT "organization_membership_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_session_user_id_idx" ON "auth_session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_verification_identifier_idx" ON "auth_verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "identity_link_user_id_idx" ON "identity_link" USING btree ("user_id");--> statement-breakpoint
CREATE POLICY "organization_app_reads_member_orgs" ON "organization" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("organization"."id" IN (SELECT m.organization_id FROM organization_membership m
        WHERE m.user_id = app_current_user() AND m.status = 'active'));--> statement-breakpoint
CREATE POLICY "auth_full_access" ON "auth_session" AS PERMISSIVE FOR ALL TO "melp_auth" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "auth_session_app_reads_own" ON "auth_session" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("auth_session"."user_id" = app_current_user());--> statement-breakpoint
CREATE POLICY "auth_session_app_updates_own" ON "auth_session" AS PERMISSIVE FOR UPDATE TO "melp_app" USING ("auth_session"."user_id" = app_current_user()) WITH CHECK ("auth_session"."user_id" = app_current_user());--> statement-breakpoint
CREATE POLICY "auth_full_access" ON "auth_user" AS PERMISSIVE FOR ALL TO "melp_auth" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "auth_user_app_reads_self" ON "auth_user" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("auth_user"."id" = app_current_user());--> statement-breakpoint
CREATE POLICY "auth_full_access" ON "auth_verification" AS PERMISSIVE FOR ALL TO "melp_auth" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "auth_full_access" ON "identity_link" AS PERMISSIVE FOR ALL TO "melp_auth" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "membership_app_reads_own" ON "organization_membership" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("organization_membership"."user_id" = app_current_user());