# ORM spike: Drizzle vs Prisma 8

**Date:** 5 December 2026 · **Status:** reviewed with Codex CLI over five rounds, both signed off; recommendation accepted by the owners ([ADR 0005](../../docs/adr/0005-orm-drizzle.md)) · **Branch:** `spike/orm`

The [tech stack review](../../docs/TECH_STACK_AI_READINESS.txt) left the ORM open between Drizzle and Prisma 8, to be decided by building the same four things with each. This folder holds both builds and the evidence.

## Versions tested

|          | Version                                                                                    | Release status on 5 Dec 2026                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drizzle  | `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11                                                | **Stable** (`latest`). 1.0 is at `1.0.0-rc.6`.                                                                                                                                     |
| Prisma 8 | CLI `prisma` 8.0.0-rc.40; `@prisma/orm-*` and `@prisma/orm-extension-pgvector` 8.0.0-rc.28 | **Release candidate.** Its own README: "Until release 8.0 it is published as `8.0.0-rc.N` … any of those versions may contain breaking changes." The stable Prisma line is 7.10.1. |

Prisma 8 is a new, contract-first product ("formerly Prisma Next"), not an upgrade of Prisma 7: different packages, schema (`contract.prisma`), migrations (`migration.ts`) and query API.

## How each was judged

The ORM-independent acceptance tests in [`packages/db/test`](../../packages/db/test) ([ADR 0004](../../docs/adr/0004-database-guarantees-as-reference-sql.md)) run **unchanged** against each ORM's own migrations, through `DB_SCHEMA_APPLIER`. Each spike also has ORM-level tests, a vector test and a scripted expand-and-contract run.

```sh
docker compose up -d postgres
pnpm --filter @melp/spike-drizzle test:integration
PRISMA_DISABLE_TELEMETRY=1 DO_NOT_TRACK=1 pnpm --filter @melp/spike-prisma test:integration
bash spikes/orm/drizzle/expand-contract/run.sh      # output: drizzle/expand-contract/output.txt
bash spikes/orm/prisma/expand-contract/run.sh       # output: prisma/expand-contract/output.txt
# Vector criterion: a pgvector 0.8+ server (the compose image has none)
docker run -d --rm --name melp-spike-pgvector -e POSTGRES_USER=melp -e POSTGRES_PASSWORD=melp -e POSTGRES_DB=vec -p 5433:5432 pgvector/pgvector:pg17
VECTOR_DATABASE_URL=postgresql://melp:melp@localhost:5433/vec pnpm --filter @melp/spike-drizzle test:integration
VECTOR_DATABASE_URL=postgresql://melp:melp@localhost:5433/vec pnpm --filter @melp/spike-prisma test:integration
```

Prisma's CLI sends telemetry by default; every Prisma command in this spike ran with `PRISMA_DISABLE_TELEMETRY=1 DO_NOT_TRACK=1`.

## Results

| Criterion                                                                                                                                                                                                                                                                                                              | Drizzle 0.45                                                  | Prisma 8 RC                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **1. RLS and the other database guarantees, tested as the real app role** (45 shared tests: tenancy, commercial rules, ledger, and five catalog tests for selected hand-written objects: FORCE RLS, named guard triggers, deferred balance triggers, the exclusion constraint, and balance-function security settings) | **45/45**                                                     | **45/45**                                                                                                     |
| ORM-level: tenant set per transaction, no leak on a pooled connection                                                                                                                                                                                                                                                  | Pass                                                          | Pass                                                                                                          |
| ORM-level: money as `bigint` above 2^53                                                                                                                                                                                                                                                                                | Pass                                                          | Pass                                                                                                          |
| ORM-level: rule lookup by event time (`effective @> $t`)                                                                                                                                                                                                                                                               | Typed builder with a `sql` fragment                           | Typed builder with an `fns.raw` fragment (and the raw lane). Neither has a native range filter.               |
| **2. Expand-and-contract**, populated database (1,000 rows), production migrate path, four code versions                                                                                                                                                                                                               | **Pass** ([output](drizzle/expand-contract/output.txt))       | **Pass** ([output](prisma/expand-contract/output.txt))                                                        |
| **3. Filtered vector query** (pgvector 0.8.7, 3,000 rows, own SQL `EXPLAIN`ed)                                                                                                                                                                                                                                         | Pass; uses the HNSW index; index **generated** by drizzle-kit | Pass; uses the HNSW index; index **hand-written**: rc.28 refuses it ("uses unregistered index type \"hnsw\"") |
| **4. Day-to-day workflow**                                                                                                                                                                                                                                                                                             | See below                                                     | See below                                                                                                     |

### Expand-and-contract (criterion 2)

Both ran the agreed sequence: rename `customer_name` to `customer_label` with **M1** add nullable column → **M2** backfill → final backfill once old writers drained (check: 0 nulls, 0 mismatches) → **M3** require the new column and relax the old one → **M4** (later release) drop the old column. Every code version succeeded inside its window; v1 after M3 and v3 after M4 were refused by the database, as expected. Afterwards 0 of the 1,000 original rows were lost or changed.

|                                   | Drizzle                                             | Prisma 8                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema steps (M1, M3, M4)         | Generated SQL, one statement per change             | Planned SQL, same statements                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Backfill                          | Hand-written SQL migration                          | Typed `dataTransform` (column-to-column `UPDATE` rendered from the builder) with automatic precheck/postcheck and a "rows still NULL" diagnostic                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Dropping a column in CI           | Generated without a prompt (no rename ambiguity)    | Refused without `--delete` consent; non-interactive flags work                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Rename in CI                      | Fails: "Interactive prompts require a TTY terminal" | Refused with `CLI.CONSENT_REQUIRED`; `--rename A:B` works without a TTY                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Backfill in its own migration** | Applied in order like any migration                 | Plain `db migrate` targets the contract head, so it does not select this same-contract backfill; it reports "Already up to date" (here, 1,003 rows were left unfilled). Deploy must target a committed ref requiring the backfill invariant: the transform declares an `invariantId`, and `db migrate --to production` runs it. The CLI has `--to` for choosing the ref; this spike writes the ref's required invariants in JSON. This is documented routing behaviour (`invariantId`: "Presence opts the transform into invariant-aware routing"), but easy to miss. |

### Vector search (criterion 3)

With `enable_seqscan = off`, each ORM's own statement plans as `Index Scan using document_chunk_embedding_idx`. **Iterative scan is essential in this constructed partner-filtered case:** without it, the index's nearest candidates all belong to partner B and are then filtered out. Both tests assert fewer than two rows without iterative scan and both rows with it; a separate psql run observed 0 rows and 2,851 rows removed by filter.

### Hand-written database objects

Neither tool models FORCE RLS, the exclusion constraint, functions, triggers or grants; both build them from hand-written SQL (Drizzle: `0000_prelude.sql`, `0002_postlude.sql`; Prisma: 2 + 23 `rawSql` steps).

- **Drift:** `drizzle-kit check` compares snapshots, not the live database. `prisma db verify --strict` introspects tables, columns and policies but not triggers, functions or exclusion constraints. Neither would notice a dropped trigger. The new catalog tests (`packages/db/test/schema-objects.test.ts`) do: a mutation run without FORCE RLS on `posting`, or without the delete trigger, failed **only** the catalog test; every behaviour test still passed.
- **Per-step checks:** Prisma's `rawSql` steps take live-schema prechecks and postchecks. Four were written (one per kind: FORCE RLS, exclusion constraint, function, grant); the other 21 are empty. Evidence: an identical function already present → step skipped, migration completes; a same-named function with a different body → refused, "the failed apply changed nothing"; and the function postcheck caught a real difference between the migration's function body and the reference copy (comments stripped). Each of the four checked steps declares a precheck and a postcheck; the function postcheck includes a body hash. Drizzle has no built-in per-operation check mechanism; its SQL can carry its own guards.

### Workflow observations

|               | Drizzle                                                           | Prisma 8                                                                                                                                          |
| ------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema source | TypeScript (`src/schema.ts`)                                      | `contract.prisma` (PSL) or a TS builder; emits `contract.json` + `contract.d.ts`                                                                  |
| Migrations    | Plain SQL files plus a journal; applied by `migrate()` in-process | Generated `migration.ts` + `ops.json` with a hash; every edit needs a self-emit (`node migration.ts`); applied by the CLI, ideally to a named ref |
| CHECK names   | As written                                                        | Names shaped `<table>_<column>_check` are reserved; 4 were renamed                                                                                |
| Policy names  | As written                                                        | Content-hash suffix added                                                                                                                         |
| Query results | Promises                                                          | `.all()` returns a thenable `AsyncIterableResult`; callbacks must `return await` (caught by our typecheck)                                        |
| Errors        | Driver errors                                                     | Structured envelopes with codes, `why` and `fix`                                                                                                  |
| Telemetry     | None                                                              | On by default; opt out per machine and in CI                                                                                                      |

## Recommendation (agreed by Claude and Codex; the owners decide)

**Choose Drizzle 0.45.** Both candidates meet all four criteria and keep every database guarantee, so the decision rests on risk and workflow:

1. **Maturity.** This is a money system. Prisma 8 is a release candidate whose own docs say any RC may break, with an upgrade guide for each RC step.
2. **An easy-to-miss routing requirement.** In Prisma 8, plain `db migrate` does not select a backfill that sits in its own same-contract migration, and reports "Already up to date". Deploys must target a committed ref that requires the backfill's invariant. That is documented and manageable, but a missed step leaves data unfilled while the command succeeds.
3. **Vector index.** Drizzle generates the HNSW index from the schema; Prisma rc.28 refuses to declare it.
4. **Equal hand-written surface.** Neither tool saves work on FORCE RLS, exclusion constraints, triggers or grants; the catalog tests guard them in either case.

**What we give up:** Prisma 8's typed data transforms with automatic checks, live-schema checks on hand-written steps, CI-friendly rename and delete consent, structured errors, live-database verify and a runtime contract signature. **Mitigations with Drizzle:** write backfills as reviewed SQL migrations that are safe to re-run (`WHERE customer_label IS NULL`); write renames as expand-and-contract steps; run the acceptance and catalog tests against every migrated database in CI.

**Revisit when** Prisma 8.0 is generally available, or when Drizzle 1.0 ships (its migration folder format changes; plan that upgrade).

## Review log

Codex CLI reviewed this spike read-only; no code changed until both agreed, and every disputed point needed evidence.

| Round | Codex finding                                                                                                     | Outcome                                                                         |
| ----- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 1     | Expand-and-contract was not exercised end to end                                                                  | Both tools ran the full M1–M4 sequence on a populated database                  |
| 1     | "Prisma: raw-SQL lane only" was false; its builder takes a typed `fns.raw` fragment                               | Prisma builder test added; typed ranges dropped as a deciding factor            |
| 1     | Behaviour tests do not prove hand-written objects exist                                                           | Five catalog tests added; mutation runs showed two removals caught only by them |
| 1     | Vector tests did not prove index use                                                                              | 3,000 rows, the ORM's own SQL `EXPLAIN`ed, iterative scan off vs on             |
| 1     | Prisma `rawSql` steps had empty checks                                                                            | Checks on one step per kind; identical, tampered and fresh replays              |
| 2     | Claude's first sequence could fail `SET NOT NULL` while old writers ran                                           | Final backfill after drain, and an M3 that relaxes the old column               |
| 4     | Prisma runner masked a failed migrate; README overstated coverage; "silent skip" was unfair to documented routing | Exit status fixed and proven with a bad ref; wording corrected                  |
| 5     | —                                                                                                                 | Both signed off                                                                 |
