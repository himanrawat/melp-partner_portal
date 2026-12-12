# 0007. The admin app is external

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Product owner

## Context

The monorepo had an `apps/admin` Next.js placeholder for Melp's admin console. Melp already has a developed admin application. It will be used by Melp staff, and to check that the API and the partner portal behave correctly, judging by the API's responses. It does not need the portal's multi-workspace design.

## Decision

Remove `apps/admin` from this repository. The existing admin app stays a separate project and integrates with this system only through the API over HTTPS. This repository builds the API endpoints admin work needs (review queues, record detail, commercial-rules management, checks of partner-portal behaviour), not admin screens.

## Consequences

- The security boundary is unchanged: the API and the database enforce every rule (ARCHITECTURE.md §§3, 6). The admin app is one more API client. Staff endpoints are authenticated and authorized in the API like any other, and actions taken for a partner record both the Melp actor and the target organization.
- The admin app cannot import `@melp/contracts` from this monorepo, so the API must publish a machine-readable contract (OpenAPI generated from the Zod contracts) for it to integrate against. Phase 0's OpenAPI/Zod contracts item covers this.
- Staff sign-in for the admin app, and its browser origin (CORS) if it calls the API from a browser, are decided when staff endpoints are built.
- Admin screen prototypes and admin screen rows are removed from PHASES.md; the admin API endpoints keep their permission rules and tests.
- Import-boundary rules now cover only `apps/portal` among frontends.
- Note (2026-12-13): `apps/melp-admin-test` is a temporary, development-only test page for the staff API ([STAFF_API.md](../STAFF_API.md)). It is not an admin app and is removed once Melp's admin app uses the API.
