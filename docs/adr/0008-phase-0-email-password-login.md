# 0008. Phase 0 login is email and password; hardening comes later

- **Status:** Accepted; approval and sign-up superseded by [0010](0010-partner-access-and-approval.md)
- **Date:** 2026-12-06
- **Deciders:** Product owner

## Context

PHASES.md planned Google and Microsoft sign-in, Melp OIDC and invitations for Phase 0. A detailed design for that (provider token verification, Microsoft email trust, invitation and recovery flows, throttling) went through several review rounds and grew large. The product owner decided the project first needs a simple, working login; security hardening follows once the project is approved. Later, a Melp admin (through the external admin app, ADR 0007) approves user accounts and assigns them to partner organizations.

## Decision

- Sign-in is **email and password** with [Better Auth](https://better-auth.com) 1.7.29 (pinned), using its defaults: sign-up allowed, its password hashing and minimum length, its built-in rate limit, database sessions. The email address is the username.
- Better Auth's routes are mounted at `/api/auth/*` (sign-up, sign-in, sign-out, get-session). The API adds `GET /me`, `GET /me/organizations` and `PUT /me/active-organization`. Every other route needs a session (global `SessionGuard`; `@Public()` opts out, e.g. health checks).
- The portal calls the API directly with CORS (`PORTAL_ORIGIN`, credentials). `BETTER_AUTH_SECRET` is required.
- Better Auth reaches PostgreSQL only through its own login, **`melp_auth`**, which can touch only `auth_user`, `auth_session`, `identity_link` and `auth_verification`. The API checks this at startup (`assertAuthLogin`). `melp_app` sees only the signed-in user's own profile, sessions and memberships, can change only a session's `active_organization_id`, and never sees passwords or tokens.
- `organization_membership` links users to partner organizations with a role (`partner_admin`, `partner_sales`, `partner_finance`, `partner_marketing`). The API only reads it. Until the admin app exists, `pnpm --filter @melp/db add-dev-member` adds members locally.
- Every user gets `approval_status = 'pending'` (not settable at sign-up). It is **recorded, not enforced**.
- An organization-scoped request takes its tenant from the session's active organization, re-checked against an active membership on every request (`IdentityService.tenantContext`).

## Deferred (decide and build later)

Google/Microsoft OAuth, Melp OIDC and enterprise SSO; invitations; password reset and email verification (needs an email provider); enforcing admin approval; staff sign-in; identity audit events; password policy beyond defaults, breached-password checks, Argon2id, custom per-account throttling; hardened cookie names and attributes. The reviewed design notes for OAuth (verify provider ID tokens ourselves, never trust Microsoft email claims, check the Microsoft tenant on every sign-in) are to be reused when OAuth is added.

*Update 2026-12-06:* the portal's sign-in and sign-up pages show "Continue with Google", "Continue with Microsoft" and "Continue with SSO" buttons for the visual design only (`apps/portal/src/app/[locale]/(auth)/_components/sso-options.tsx`). They make no request; a click says the option isn't available yet and points to email and password. Nothing above changes: OAuth and SSO stay deferred.

## Consequences

- Anyone who can reach the API can create an account. Accounts see no partner data until a membership exists, and partner data stays behind row-level security as before.
- PHASES.md's Phase 0 sign-in items are partly deferred; its exit checklist now points here.
- `@melp/db` depends on `kysely` only so that it and the API resolve the same `drizzle-orm` copy (kysely is an optional peer of drizzle-orm, and Better Auth brings it in). Two copies break Drizzle's types.
