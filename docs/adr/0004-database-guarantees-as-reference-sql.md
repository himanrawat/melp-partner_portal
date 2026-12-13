# 0004. Database guarantees as reference SQL

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Engineering owner

## Context

The ORM (Drizzle or Prisma 8) is still open. The design's hardest guarantees (tenant isolation, non-overlapping rule versions, maker-checker, a balanced append-only ledger) are enforced by PostgreSQL, not by the ORM, and must not be lost in the choice.

## Decision

State those guarantees once as plain SQL in `packages/db/reference/`, with Vitest tests that run against real PostgreSQL as the non-owner application role. CI runs them on every push. The ORM spike passes only if the chosen ORM's schema and migrations pass the same tests.

## Consequences

- The ORM spike has an objective acceptance test.
- The reference SQL is not the production migration; once the ORM is chosen, the tests switch to its migrations and the reference SQL is retired or kept as documentation.
- The schema owner role in production needs `BYPASSRLS` for the ledger balance trigger; the app role never has it.
- The worker's ledger service connects as its own login, `melp_ledger`, the only role that can post money; the API's `melp_app` cannot (agreed in review, below).

## Update (2026-12-05): reference SQL retired

As this ADR planned, the acceptance tests now run against `packages/db`'s own Drizzle migrations ([ADR 0005](0005-orm-drizzle.md)) by default, locally and in CI, and `packages/db/reference/` was removed; it remains in git history. The decision above is unchanged: the guarantees are still judged by these tests, now applied to the real migrations. `DB_SCHEMA_APPLIER` stays as an override, which the ORM spikes use. CI also runs a drift gate (`drizzle-kit generate` must confirm a clean schema and write no new migration; it compares the schema with drizzle-kit's snapshot, not with the migration SQL) and applies the migrations with the real `migrate` command on a fresh database.

## Review

Codex CLI reviewed this code in read-only mode over four rounds (5 December 2026). Each finding was reproduced against the original schema before any change. The fixes were agreed with evidence first, then implemented, and the original attacks were rerun to confirm each one now fails:

| Finding                                                                                | Fix                                                                                    |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| A temporary table named `posting` could stand in for the real one in the balance check | `pg_temp` last on the search path; schema-qualified tables                             |
| An empty journal committed                                                             | Balance check also fires for new journals                                              |
| A version could be inserted already approved and backdated                             | Versions start as drafts; the database sets the approval time with `clock_timestamp()` |
| A submitted version could return to draft and be edited                                | `in_review → rejected` is final; changes go into a new draft                           |
| The API could claim to be the posting service                                          | Separate `melp_ledger` login; the API has no ledger write grants                       |
| Organizations were visible across partners                                             | RLS on `organization`                                                                  |
| Logs could contain tokens and secrets                                                  | Route template only; no message or stack outside development; allow-listed error types |
