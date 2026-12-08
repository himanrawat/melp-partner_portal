-- Hand-written (ADR 0006): what Drizzle cannot declare for the outbox.
-- FORCE RLS: policies apply to the table owner too.
ALTER TABLE "outbox_event" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "outbox_receipt" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- melp_app (the API) may only INSERT events, naming only these columns; the
-- rest take their defaults. It cannot read, update or delete any row, so the
-- writer generates the id itself instead of using RETURNING.
GRANT INSERT (id, topic, schema_version, organization_id, payload) ON outbox_event TO melp_app;
--> statement-breakpoint
-- melp_worker (the relay) reads only the columns its claim, outcome and repair
-- queries use or return: never payload or organization_id.
GRANT SELECT (id, topic, schema_version, occurred_at, status, published_at, attempts,
              last_error_type, next_attempt_at, claimed_until, claim_token)
  ON outbox_event TO melp_worker;
--> statement-breakpoint
-- ...and updates only the relay's status columns.
GRANT UPDATE (status, published_at, attempts, last_error_type, next_attempt_at, claimed_until, claim_token)
  ON outbox_event TO melp_worker;
--> statement-breakpoint
-- The repair scan reads receipts; it never writes them.
GRANT SELECT (event_id, consumer) ON outbox_receipt TO melp_worker;
