# 0009. Complete local development before UAT and deployment

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decider:** Product owner

## Context

The original Phase 0 plan combined local foundations with staging, rollback and restore checks. The product owner clarified the delivery order: complete local development first, then move to UAT, staging and live. Asking for a staging environment before local development is complete does not advance Phase 0.

## Decision

Phase 0 exits when its local foundation and accessibility criteria are satisfied. Run its API, database, worker, portal, contract and accessibility checks locally and in CI. UAT, staging, rollback, restore exercises and production hosting are subsequent release-readiness work and retain their own evidence requirements. No local result is represented as a staging or production result.

Sign-in for this milestone remains email and password under [ADR 0008](0008-phase-0-email-password-login.md). Google/Microsoft OAuth, Melp OIDC, invitations, staff sign-in and account-approval enforcement remain deferred as that ADR states. The external admin app boundary remains [ADR 0007](0007-admin-app-is-external.md); its deployed-origin integration check waits for UAT or staging.

## Consequences

- `PHASES.md` separates the local Phase 0 exit checklist from UAT/staging/live validation.
- Finance, product, channel and brand decisions remain part of later commercial and launch work where named; they are not Phase 0 exit requirements. An approval is not inferred from passing tests or from a prototype.
- The launch gate still requires its signed schedules, approved rules and named owners; this decision does not waive it.
