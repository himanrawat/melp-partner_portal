CREATE TABLE "outbox_event" (
	"id" uuid PRIMARY KEY NOT NULL,
	"topic" text NOT NULL,
	"schema_version" smallint NOT NULL,
	"organization_id" uuid,
	"payload" jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"published_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error_type" text,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_until" timestamp with time zone,
	"claim_token" uuid,
	CONSTRAINT "outbox_event_topic_format" CHECK ("outbox_event"."topic" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
	CONSTRAINT "outbox_event_schema_version_positive" CHECK ("outbox_event"."schema_version" >= 1),
	CONSTRAINT "outbox_event_status_values" CHECK ("outbox_event"."status" IN ('pending', 'published', 'blocked')),
	CONSTRAINT "outbox_event_published_has_time" CHECK (("outbox_event"."status" = 'published') = ("outbox_event"."published_at" IS NOT NULL)),
	CONSTRAINT "outbox_event_attempts_non_negative" CHECK ("outbox_event"."attempts" >= 0),
	CONSTRAINT "outbox_event_payload_size" CHECK (octet_length("outbox_event"."payload"::text) <= 8192),
	CONSTRAINT "outbox_event_error_type_format" CHECK ("outbox_event"."last_error_type" IS NULL OR "outbox_event"."last_error_type" ~ '^[A-Za-z][A-Za-z0-9_]{0,99}$')
);
--> statement-breakpoint
ALTER TABLE "outbox_event" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "outbox_receipt" (
	"event_id" uuid NOT NULL,
	"consumer" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_receipt_event_id_consumer_pk" PRIMARY KEY("event_id","consumer"),
	CONSTRAINT "outbox_receipt_consumer_format" CHECK ("outbox_receipt"."consumer" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$')
);
--> statement-breakpoint
ALTER TABLE "outbox_receipt" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "outbox_event" ADD CONSTRAINT "outbox_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_receipt" ADD CONSTRAINT "outbox_receipt_event_id_outbox_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."outbox_event"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outbox_event_due_idx" ON "outbox_event" USING btree ("next_attempt_at","id") WHERE "outbox_event"."status" = 'pending';--> statement-breakpoint
CREATE POLICY "outbox_app_inserts" ON "outbox_event" AS PERMISSIVE FOR INSERT TO "melp_app" WITH CHECK ("outbox_event"."organization_id" = app_current_org()
        OR ("outbox_event"."organization_id" IS NULL AND current_setting('app.actor_kind', true) = 'melp_staff'));--> statement-breakpoint
CREATE POLICY "outbox_worker_reads" ON "outbox_event" AS PERMISSIVE FOR SELECT TO "melp_worker" USING (true);--> statement-breakpoint
CREATE POLICY "outbox_worker_updates" ON "outbox_event" AS PERMISSIVE FOR UPDATE TO "melp_worker" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "receipt_worker_reads" ON "outbox_receipt" AS PERMISSIVE FOR SELECT TO "melp_worker" USING (true);