ALTER TABLE "audit_event" ADD COLUMN "role_before" text;--> statement-breakpoint
ALTER TABLE "audit_event" ADD COLUMN "role_after" text;--> statement-breakpoint
ALTER TABLE "audit_event" ADD COLUMN "status_before" text;--> statement-breakpoint
ALTER TABLE "audit_event" ADD COLUMN "status_after" text;--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_change_format" CHECK (("audit_event"."role_before" IS NULL OR "audit_event"."role_before" ~ '^[a-z][a-z0-9_]*$')
        AND ("audit_event"."role_after" IS NULL OR "audit_event"."role_after" ~ '^[a-z][a-z0-9_]*$')
        AND ("audit_event"."status_before" IS NULL OR "audit_event"."status_before" ~ '^[a-z][a-z0-9_]*$')
        AND ("audit_event"."status_after" IS NULL OR "audit_event"."status_after" ~ '^[a-z][a-z0-9_]*$'));