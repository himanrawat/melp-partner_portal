# 0005. Use Drizzle as the ORM

- **Status:** Accepted (2026-12-05)
- **Date:** 2026-12-05
- **Deciders:** Engineering owner with security owner; spike reviewed by Claude and Codex CLI

## Context

The tech stack review left the ORM open between Drizzle and Prisma 8, to be chosen by a spike against four criteria: an RLS-protected table tested as the real app role, an expand-and-contract migration, a filtered vector query, and the day-to-day workflow. The full evidence is in [spikes/orm/README.md](../../spikes/orm/README.md).

Both candidates met all four criteria: each passed the 45 shared database acceptance tests against its own migrations, a populated expand-and-contract rename through its production migrate path, and a partner-filtered HNSW vector search. Neither models FORCE RLS, exclusion constraints, functions, triggers or grants; both need hand-written SQL for them.

## Decision

Use **Drizzle** (`drizzle-orm` 0.45, `drizzle-kit` 0.31) for `packages/db`.

1. It is a stable release; Prisma 8 is a release candidate whose own docs say any RC may break.
2. Prisma 8's same-contract backfills run only when the deploy targets a ref requiring their invariant; plain `db migrate` reports "Already up to date". Documented, but easy to miss in a money system.
3. drizzle-kit generates the HNSW index from the schema; Prisma 8 rc.28 refuses to declare it.

## Consequences

- Hand-written SQL migrations hold FORCE RLS, the exclusion constraint, functions, triggers and grants. The acceptance and catalog tests run against these migrations by default, locally and in CI. CI rejects schema changes when `drizzle-kit generate` would write a new migration (see ADR 0004's update).
- Backfills are reviewed SQL migrations that are safe to re-run; renames are written as expand-and-contract steps, never as interactive drizzle-kit renames.
- We forgo Prisma 8's typed data transforms with automatic checks, per-step live-schema checks, CI consent flags and structured errors.
- Revisit when Prisma 8.0 is generally available or when Drizzle 1.0 ships (its migration format changes).
