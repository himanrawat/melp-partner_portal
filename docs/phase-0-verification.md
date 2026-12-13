# Phase 0 local verification

This records the repeatable checks for the local development item in [PHASES.md](PHASES.md#exit-checklist). It does not stand in for UAT, staging, rollback or restore evidence (ADR 0009). Run with Node 22 (`source ~/.nvm/nvm.sh && nvm use 22`).

## Automated checks

| Area                            | Command or CI gate                                                                                  | Expected proof                                                                                                                                                                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Portal, API and shared packages | `pnpm check` (`check` CI job)                                                                       | Types, lint, import boundaries, unit tests and production builds pass.                                                                                                                                                                  |
| API contract                    | `pnpm --filter @melp/contracts openapi:check` (`check` job)                                         | Published OpenAPI matches Zod contracts.                                                                                                                                                                                                |
| Migrations and tenant isolation | `pnpm --filter @melp/db test:integration` (`database` job)                                          | Fresh migration, drift check, RLS and schema tests pass under real database roles.                                                                                                                                                      |
| Worker and API integration      | `pnpm --filter @melp/api test:integration` (`database` job)                                         | Health, outbox delivery, shutdown, ledger and Redis/database paths pass. The worker test checks `/health/live`, `/health/ready`, `/health/progress` and `/metrics`.                                                                     |
| Worker observability            | `pnpm --filter @melp/api exec vitest run src/platform/worker/worker-metrics.test.ts` (`pnpm check`) | Internal metrics contain counts and ages, omit absent values, and expose no queue names, IDs or payloads.                                                                                                                               |
| Portal flag                     | `pnpm --filter @melp/portal test` (`pnpm check`)                                                    | `TEAM_PREVIEW_ENABLED=true` shows the Team preview to partner admins; `false` removes its navigation and Home card and denies the direct preview. Invalid values fail. API authorization remains independent of this presentation flag. |

CI is defined in [check.yml](../.github/workflows/check.yml). Its database job provisions PostgreSQL and Redis and runs migrations twice. A local `pnpm check` needs a host that allows loopback sockets because the HTTP test listens on an ephemeral port. A failed socket bind in a restricted shell is not a passing check.

## Local probes and failure paths

With PostgreSQL, Redis, the migrated API, and worker running (see [README](../README.md)):

| Probe                                       | Healthy result                   | Failure result to verify                                                                 |
| ------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------- |
| `curl -i localhost:3002/health/live`        | 200                              | Process stopped: connection fails.                                                       |
| `curl -i localhost:3002/health/ready`       | 200, `database: ok`              | Database unavailable or API draining: 503. Liveness remains independent of the database. |
| `curl -i localhost:3003/health/live`        | 200                              | Stale relay heartbeat: 503.                                                              |
| `curl -i localhost:3003/health/ready`       | 200, database and Redis `ok`     | Either dependency unavailable or worker draining: 503.                                   |
| `curl -i localhost:3003/health/progress`    | 200, counts and ages             | Query failure: 503 with a generic response. No IDs or payloads.                          |
| `curl -i localhost:3003/metrics`            | 200, numeric text samples        | Progress query failure: 503. Keep the worker port internal.                              |
| Portal account request with API unavailable | Account outage screen with Retry | Never render a false empty workspace or zero business data.                              |

The API access log records request ID, method, route **template**, status and duration, without URL values, headers or bodies. The API HTTP test checks error redaction and request ID behavior. The worker's metrics are fixed-name numeric samples suitable for a later collector; they are not a deployed OpenTelemetry, Sentry or PostHog installation. Those external integrations and alerting require the later hosting and privacy decisions.

## Local feature switch

Set `TEAM_PREVIEW_ENABLED=false` in `apps/portal/.env` and restart the portal to hide the planned Team page. Set it to `true` or remove it to restore the preview. This switch controls presentation only; it grants no API access. The unit tests exercise both settings in CI without a running service.

## Verification record

| Date       | Check                                                                         | Result                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | Portal typecheck and unit tests under Node 22                                 | Passed after localization: 7 test files, 41 tests.                                                                                                      |
| 2026-12-08 | API typecheck and worker metrics unit test under Node 22                      | Passed: 1 metrics test.                                                                                                                                 |
| 2026-12-08 | Full `pnpm check` under Node 22 with loopback sockets available               | Passed again after localization: typecheck, lint, 321-module boundary scan, unit tests and builds.                                                      |
| 2026-12-08 | `pnpm --filter @melp/contracts openapi:check`                                 | Passed.                                                                                                                                                 |
| 2026-12-08 | `pnpm --filter @melp/db test:integration` against local PostgreSQL            | Passed: 7 files, 89 tests.                                                                                                                              |
| 2026-12-08 | `pnpm --filter @melp/api test:integration` against local PostgreSQL and Redis | Passed: 7 files, 77 tests, including the new `/metrics` check.                                                                                          |
| 2026-12-08 | Read-only probes of already-running API and worker                            | API and worker `/health/live` and `/health/ready`, worker `/health/progress` and `/metrics` all returned 200; readiness named the healthy dependencies. |

The full check first encountered `EPERM` in a restricted execution shell because the API HTTP test binds an ephemeral socket. The successful run used an environment where loopback sockets were available. The CI workflow will run these committed checks on the next push or pull request; a run for these uncommitted edits cannot yet be recorded.
