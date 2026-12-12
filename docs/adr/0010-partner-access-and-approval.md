# 0010. Partner sign-up, Melp approval and the staff API

- **Status:** Accepted
- **Date:** 2026-12-12
- **Deciders:** Product owner

## Context

ADR 0008 recorded `approval_status` without enforcing it, and let anyone sign up through Better Auth with no organization. The product owner has since defined how partners get in ([PARTNER_ACCESS_PLAN.md](../PARTNER_ACCESS_PLAN.md)):

1. A partner fills in the website form or Melp reaches out; Melp creates the account and gives a temporary password, which the partner changes at first sign-in.
2. A partner signs up in the portal and waits for Melp. Declined, the account is closed. Accepted, the partner reaches the dashboard.

Each company is one organization, recognised by its email domain. Melp decides, when it accepts, whether the organization may add more members and which role the first user gets.

## Decision

- **Approval is enforced.** `IdentityService.tenantContext` refuses every organization-scoped request (403) unless the user is `approved` and has no `must_change_password` flag. A `rejected` user cannot start a session: Better Auth's `session.create.before` hook refuses with code `ACCOUNT_CLOSED`. Declining also ends the user's open sessions. This supersedes the "recorded, not enforced" line of ADR 0008.
- **Sign-up goes through the API.** Better Auth's own sign-up is disabled (`disableSignUp`). `POST /sign-up` (public) takes name, email, company and password; creates a pending user, an organization and that user's pending `partner_admin` membership; then signs the user in.
- **One organization per company domain.** `organization.email_domain` is unique. Public mail domains (a fixed list in `modules/access/email-domain.ts`) are stored as null and never grouped. A second sign-up from a taken domain gets 409 `company_has_account` ("your company already has an account; contact Melp"); joining an existing organization is Phase 3. Declining releases the domain.
- **New actor kinds for row-level security.** `partner_signup` may insert one organization (with `allow_members = false`) and the signed-in user's own pending `partner_admin` membership, and read nothing back. `melp_staff` may read and change organizations and memberships, and nothing else. `melp_app` gets table-level INSERT on both tables (Drizzle writes every column), column-level UPDATE, and SELECT on `auth_user.must_change_password` only. Everything about users and passwords still goes through Better Auth's login (`AuthAccounts`).
- **Staff API, interim authentication.** `/staff/partner-requests` (list, accept, decline) and `POST /staff/partners` (create an approved account with a temporary password) are for the external admin app (ADR 0007). Until staff sign-in exists they take a bearer token, `MELP_STAFF_API_TOKEN`; unset, the endpoints refuse every call.
- **Temporary passwords.** Accounts Melp creates carry `must_change_password`. `POST /me/password` changes the password through Better Auth and clears the flag. `GET /me` reports the flag so the portal can route the user.

## Consequences

- The portal must route by `/me`: change the password first, then a waiting or closed screen, and only then the dashboard. The API refuses partner data regardless of what the page shows.
- Staff actions are not in the audit log yet: there is no staff identity behind the shared token. Staff sign-in replaces the token, and adds audit events.
- The temporary password is returned once to the staff caller; no email is sent until the outbox has an email handler (Phase 3).
- `POST /sign-up` relies on Better Auth's rate limit only for the sign-in step; a dedicated limit is still to do.
- Tests create accounts with `src/test-fixtures/accounts.ts`, since Better Auth's sign-up route is closed.
