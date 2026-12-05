CREATE TABLE "outbox_consumer_block" (
	"event_id" uuid NOT NULL,
	"consumer" text NOT NULL,
	"error_type" text NOT NULL,
	"blocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_consumer_block_event_id_consumer_pk" PRIMARY KEY("event_id","consumer"),
	CONSTRAINT "outbox_consumer_block_consumer_format" CHECK ("outbox_consumer_block"."consumer" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
	CONSTRAINT "outbox_consumer_block_error_type_format" CHECK ("outbox_consumer_block"."error_type" ~ '^[A-Za-z][A-Za-z0-9_]{0,99}$')
);
--> statement-breakpoint
ALTER TABLE "outbox_consumer_block" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "outbox_event" ADD COLUMN "receipts_complete_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outbox_event" ADD COLUMN "next_receipt_check_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outbox_consumer_block" ADD CONSTRAINT "outbox_consumer_block_event_id_outbox_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."outbox_event"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outbox_event_receipt_check_idx" ON "outbox_event" USING btree ("next_receipt_check_at","id") WHERE "outbox_event"."status" = 'published' AND "outbox_event"."receipts_complete_at" IS NULL;--> statement-breakpoint
CREATE INDEX "outbox_event_blocked_idx" ON "outbox_event" USING btree ("id") WHERE "outbox_event"."status" = 'blocked';--> statement-breakpoint
ALTER TABLE "outbox_event" ADD CONSTRAINT "outbox_event_receipt_columns_published" CHECK (("outbox_event"."receipts_complete_at" IS NULL AND "outbox_event"."next_receipt_check_at" IS NULL) OR "outbox_event"."status" = 'published');--> statement-breakpoint
CREATE POLICY "outbox_ledger_reads" ON "outbox_event" AS PERMISSIVE FOR SELECT TO "melp_ledger" USING (true);--> statement-breakpoint
CREATE POLICY "receipt_ledger_inserts" ON "outbox_receipt" AS PERMISSIVE FOR INSERT TO "melp_ledger" WITH CHECK ("outbox_receipt"."consumer" LIKE 'ledger.%');--> statement-breakpoint
CREATE POLICY "receipt_ledger_reads" ON "outbox_receipt" AS PERMISSIVE FOR SELECT TO "melp_ledger" USING ("outbox_receipt"."consumer" LIKE 'ledger.%');--> statement-breakpoint
CREATE POLICY "block_worker_reads" ON "outbox_consumer_block" AS PERMISSIVE FOR SELECT TO "melp_worker" USING (true);--> statement-breakpoint
CREATE POLICY "block_ledger_inserts" ON "outbox_consumer_block" AS PERMISSIVE FOR INSERT TO "melp_ledger" WITH CHECK ("outbox_consumer_block"."consumer" LIKE 'ledger.%');--> statement-breakpoint
CREATE POLICY "block_ledger_reads" ON "outbox_consumer_block" AS PERMISSIVE FOR SELECT TO "melp_ledger" USING ("outbox_consumer_block"."consumer" LIKE 'ledger.%');