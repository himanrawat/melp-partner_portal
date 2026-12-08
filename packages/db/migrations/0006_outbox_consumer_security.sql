-- Hand-written (ADR 0006, step 4a-2): what Drizzle cannot declare.
ALTER TABLE "outbox_consumer_block" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- melp_worker: repair reads and updates its two receipt-tracking columns.
GRANT SELECT (receipts_complete_at, next_receipt_check_at),
      UPDATE (receipts_complete_at, next_receipt_check_at)
  ON outbox_event TO melp_worker;
--> statement-breakpoint
-- melp_worker: repair skips permanently failed (event, consumer) pairs and
-- the progress signals count them.
GRANT SELECT (event_id, consumer, error_type, blocked_at) ON outbox_consumer_block TO melp_worker;
--> statement-breakpoint
-- melp_ledger, the first consumer login: reads the event it handles (its
-- payload is minimal by contract), never the relay's columns, never writes it.
GRANT SELECT (id, topic, schema_version, organization_id, payload) ON outbox_event TO melp_ledger;
--> statement-breakpoint
-- ...writes its own receipts (RLS: only ledger.* consumers). SELECT is needed
-- for INSERT ... ON CONFLICT DO NOTHING RETURNING.
GRANT SELECT (event_id, consumer), INSERT (event_id, consumer) ON outbox_receipt TO melp_ledger;
--> statement-breakpoint
-- ...and records its own permanent failures.
GRANT SELECT (event_id, consumer), INSERT (event_id, consumer, error_type) ON outbox_consumer_block TO melp_ledger;
