CREATE TABLE "document_access_metadata" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_visibility_check" CHECK ("document_access_metadata"."visibility" IN ('private', 'organization')),
	CONSTRAINT "document_version_positive" CHECK ("document_access_metadata"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "document_access_metadata" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "role" (
	"name" text PRIMARY KEY NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "app_role_name_format" CHECK ("role"."name" ~ '^[a-z][a-z0-9_]*$')
);
--> statement-breakpoint
CREATE TABLE "permission_grant" (
	"role_name" text NOT NULL,
	"permission" text NOT NULL,
	CONSTRAINT "permission_grant_role_name_permission_pk" PRIMARY KEY("role_name","permission"),
	CONSTRAINT "permission_name_format" CHECK ("permission_grant"."permission" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$')
);
--> statement-breakpoint
ALTER TABLE "document_access_metadata" ADD CONSTRAINT "document_access_metadata_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_access_metadata" ADD CONSTRAINT "document_access_metadata_owner_user_id_auth_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."auth_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_grant" ADD CONSTRAINT "permission_grant_role_name_role_name_fk" FOREIGN KEY ("role_name") REFERENCES "public"."role"("name") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "document_app_reads_permitted" ON "document_access_metadata" AS PERMISSIVE FOR SELECT TO "melp_app" USING ("document_access_metadata"."organization_id" = app_current_org() AND "document_access_metadata"."deleted_at" IS NULL
        AND ("document_access_metadata"."owner_user_id" = app_current_user() OR "document_access_metadata"."visibility" = 'organization'));--> statement-breakpoint
CREATE POLICY "document_app_inserts_owned" ON "document_access_metadata" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK ("document_access_metadata"."organization_id" = app_current_org() AND "document_access_metadata"."owner_user_id" = app_current_user()
        AND "document_access_metadata"."deleted_at" IS NULL AND "document_access_metadata"."version" = 1);--> statement-breakpoint
ALTER POLICY "audit_partner_admin_reads_own" ON "audit_event" TO melp_app USING ("audit_event"."organization_id" = app_current_org() AND EXISTS (
        SELECT 1 FROM organization_membership m
        WHERE m.organization_id = "audit_event"."organization_id" AND m.user_id = app_current_user()
          AND m.status = 'active' AND EXISTS (
            SELECT 1 FROM permission_grant p WHERE p.role_name = m.role AND p.permission = 'audit.read')));