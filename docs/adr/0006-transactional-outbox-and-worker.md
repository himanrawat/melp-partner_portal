# 0006. Transactional outbox and worker

- **Status:** Accepted. Implemented in step 4a-1 (tables, writer) and step 4a-2 (worker), with the amendment below.
- **Date:** 2026-12-05
- **Deciders:** Engineering owner; design reviewed by Claude and Codex CLI over two rounds before any code

## Context

Business changes must trigger background work: ledger postings (only the worker's `melp_ledger` login may post), notifications, deadline checks ([ARCHITECTURE.md §§8–9](../ARCHITECTURE.md#9-background-work-and-events)). PostgreSQL is the source of truth; Redis is disposable and is never the record of anything whose loss changes an outcome. Delivery is at least once.

## Decision

**Logins.** A third login, `melp_worker`, runs the outbox relay and generic jobs. It is not a superuser, cannot bypass RLS, owns nothing, cannot read partner tables and cannot write ledger tables. `melp_ledger` stays reserved for the ledger service.

**Outbox table** (`outbox_event`): `id`, `topic`, `schema_version`, `organization_id` (nullable), `payload` (jsonb), `occurred_at`, `status` (`pending` | `published` | `blocked`), `published_at`, `attempts`, `last_error_type` (an error class name, never a message), `next_attempt_at`, `claimed_until`, `claim_token`. Rows are retained; deletion needs a later, explicit retention decision.

- RLS enabled and forced. `melp_app`: INSERT only, `WITH CHECK (organization_id = app_current_org() OR (organization_id IS NULL AND current_setting('app.actor_kind', true) = 'melp_staff'))`. `melp_worker`: explicit `SELECT USING (true)` and `UPDATE USING (true) WITH CHECK (true)` policies, `SELECT` on every column the claim, outcome and repair queries read or return, including columns named in `RETURNING`, and `UPDATE` only on the relay's status columns. Nobody can delete.
- The API writes events only through `OutboxWriter.write(tx, …)` inside `Database.withTenant()`, so an event commits or rolls back with its business change. Global events (no organization, such as program-rule transitions) use a separate `writeGlobal(tx, …)` in a staff transaction; it ships with the commercial-rules module. `writeGlobal` requires an explicit Melp-staff permission check and records the actor, reason and rule transition in the audit log in the same transaction; partner actors are denied.
- Each `(topic, schema_version)` has a Zod payload schema in `@melp/contracts`: identifiers and the minimum data its consumers need, at most 8 KB, validated before insert. Sensitive fields stay in their source tables. Payloads and exception messages are never logged.

**Registry.** Each registered `(topic, schema_version)` declares its consumers. The relay blocks an unregistered or incompatible pair (`status = 'blocked'`, `last_error_type = 'UnregisteredTopic'`); a worker never completes an unknown job. _Consumers before producers_: every relay replica must run the new registry before any producer emits a new pair.

**Relay (lease, no lock across I/O).**

1. Short transaction: claim due rows (`status = 'pending'`, `next_attempt_at <= now()`, lease free) with `FOR UPDATE SKIP LOCKED`, set `claimed_until = now() + lease` and a fresh `claim_token`; commit.
2. With no transaction open, enqueue each claimed event through a fail-fast Redis producer (offline queue disabled, per-call deadline shorter than the lease). The job holds only `{ eventId, topic, schemaVersion }`.
3. Short transaction per outcome, **fenced**: every update requires `status = 'pending' AND claim_token = $token`; zero rows updated means the claim went stale and the outcome is discarded. Success sets `status = 'published'` and `published_at = now()`. Failure increments `attempts`, records `last_error_type`, and sets `next_attempt_at` by bounded backoff; after the maximum attempts, or on a permanent error, the row becomes `blocked`.

A crash between steps 2 and 3 lets the lease expire; the row is re-claimed and re-enqueued.

**Receipts and repair.** `outbox_receipt (event_id, consumer)` is both the consumer's idempotency key and its delivery evidence. A database consumer handles an event in one transaction under its own login: insert the receipt (on conflict do nothing); if nothing was inserted, return success without effect; otherwise perform its database effect and commit both together. This guarantees **one database effect**. Consumers with external effects (email, payment providers) are at least once unless they use the provider's idempotency key or a reconciliation step. Each consumer login receives the receipt-table `INSERT` and `SELECT` privileges and RLS policies needed for its conflict check and `RETURNING` clause. `melp_worker` also receives `SELECT` on `outbox_receipt(event_id, consumer)` and an explicit `SELECT USING (true)` policy so repair can identify missing receipts; it receives no receipt `INSERT`, `UPDATE`, or `DELETE` grant. A periodic repair scan finds published events older than a threshold for which **at least one declared consumer** lacks a receipt. It ensures a runnable job exists: it leaves waiting or active jobs alone, and removes a completed or terminally failed job before re-enqueuing with `jobId = eventId`. Consumers recheck receipts when executing. This recovers jobs lost from Redis. BullMQ `jobId = eventId` suppresses duplicates only while the job remains in Redis (and ignores a re-add while a completed job is retained); it is not relied on for correctness. Redis runs with append-only persistence and `noeviction` as extra safeguards.

**Worker process.** Same codebase (`apps/api/src/worker.ts`), a NestJS application context with no public HTTP. It has its own config, its own startup capability check for `melp_worker`, and a fail-fast producer connection plus consumer connections with `maxRetriesPerRequest: null`. An internal health endpoint reports loop liveness (heartbeat) and **progress**: oldest-due age, due and blocked counts, enqueue failures, queue depth, failed jobs, and receipt lag. Readiness checks PostgreSQL and Redis connectivity. Heartbeat establishes loop liveness; aging due work, failures and receipt lag establish progress. Graceful shutdown stops claiming, finishes the current batch, waits for active jobs up to a timeout, then closes Redis and the pools.

## Consequences

- Delivery is at least once. Every consumer must be idempotent; database consumers get that from receipts.
- Exporting the progress signals as OpenTelemetry metrics and alerting on them belong to the Phase 0 observability item, which is a dependency for production.
- Implementation is split for review: **4a-1** covers the migration (tables, `melp_worker`, RLS, grants, catalog tests) and `OutboxWriter` with the payload registry, with no Redis. **4a-2** covers the worker process, relay, BullMQ, the receipt handler base, repair, health and signals, with failure-injection tests: Redis loss after publish, replay of a removed job, permanent handler failure, Redis down during enqueue, and stale fenced outcomes. Receipt conflict and duplicate-effect tests run under **each actual consumer login**; repair tests include a completed, retained job with a missing receipt. **4b**, the ledger service, comes after.

## Amendment (step 4a-2)

- **Date:** 2026-12-06
- **Why:** the implementation design was reviewed by Claude and Codex CLI over four rounds before code, then the implementation over three verification rounds. These rules refine the decision above; where they differ, they win.

1. **Permanent consumer failures are not re-driven.** A consumer that fails permanently (invalid payload, a rule that can never pass) records `(event_id, consumer, error_type)` in `outbox_consumer_block`, then fails the job without retries. The worker ends retries only after it has read that committed row itself; if the row is missing or cannot be read, the job is retried. Error types stored anywhere are class-name shaped, never messages. Repair skips blocked pairs and the progress signals report their count and age. An operator re-drives a pair by fixing the cause and deleting its row as the schema owner. Jobs that failed only after exhausting transient retries are still re-driven by repair.
2. **Repair works in bounded pages over all history.** Each published event carries `next_receipt_check_at` (set at publication) and `receipts_complete_at` (set once every declared consumer has a receipt). Each repair cycle claims a bounded page of events due for a check with `FOR UPDATE SKIP LOCKED`, moves their next check forward, then checks receipts and blocks for those events only. A cycle's work does not grow with retained history, and no event is ever excluded by age.
3. **A published pair's consumers never change.** Once a `(topic, schema_version)` has been published, its consumer list is fixed and its registry entry and handlers stay while its events are retained. Adding a consumer means a new schema version. `packages/contracts/src/outbox-registry.lock.json` records every pair; a test keeps it equal to `OUTBOX_REGISTRY`, and CI fails if the branch's lock removes or changes a pair present in the lock on `main`. `main` must be a protected branch for this check to hold.
4. **Timing fits inside the lease.** The relay enqueues a claimed batch concurrently under one batch deadline and writes every outcome in one fenced statement. The worker refuses to start unless enqueue timeout + database connect timeout + statement timeout + 5 s is shorter than the lease. The producer uses ioredis `commandTimeout` as well: a hung Redis keeps its connection "ready", so a readiness check alone cannot detect it (measured against Redis 7.4).
5. **The relay claims nothing while Redis is known to be unreachable**, so an outage does not spend every event's attempts.
6. **Shutdown has a hard deadline.** After `WORKER_SHUTDOWN_TIMEOUT_MS` the process exits without closing pools under an active handler; the job's lock expires and its receipt transaction commits or rolls back. The supervisor's grace period must be longer.
7. **Consumer logins.** A consumer's name starts with its login's area (`ledger.*` runs as `melp_ledger`); RLS lets that login write and read only its own area's receipts and blocks. `melp_ledger` may read an event's `id, topic, schema_version, organization_id, payload`, never the relay's columns.
