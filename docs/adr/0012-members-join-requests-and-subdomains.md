# 0012. Members, join requests and organization subdomains

- **Status:** Accepted
- **Date:** 2026-12-13
- **Deciders:** Product owner

## Context

One company email domain means one organization (ADR 0010). When Melp accepts a partner, it decides whether the organization may have more members. Phase 3 of [PARTNER_ACCESS_PLAN.md](../PARTNER_ACCESS_PLAN.md) covers what that allows:

- colleagues who sign up with the same domain ask to join;
- the organization's admin, or Melp, accepts or declines them;
- the admin creates basic users;
- each organization gets its own address (`abc.melppartner.com`).

The earlier Team draft (`draft/team.ts`) described email invitations. No email provider has been chosen yet, so this ADR replaces that draft.

## Decision

- **Join requests.** A portal sign-up whose domain belongs to an organization that allows members creates a pending, non-admin membership (`partner_sales`). If the organization does not allow members, the sign-up is refused with "your company already has an account" (ADR 0010).
  - The person sees a waiting screen naming the organization (`GET /me` → `joinRequest`).
  - The admin sees the request on Team and accepts it with a basic role (sales, finance or marketing), or declines it. Melp can do the same through `POST /staff/partner-requests/:userId/accept|decline`, which now report `kind: "join"`.
  - Accepting approves the account and activates the membership.
  - Declining closes the account and ends its sessions, as for a declined partner.
- **Basic users.** An admin of an organization that allows members adds a person by name, work email and basic role (`POST /team/members`).
  - The email must use the organization's own domain.
  - The account is approved and active at once. It has a temporary password that the API returns once. The person must change it at first sign-in.
  - Admins change basic roles (`PATCH /team/members/:membershipId`). They never create or demote a partner admin. Only Melp changes admins (`PATCH /staff/organizations/:organizationId/members/:userId`).
- **Who may do this is enforced in the database.**
  - Row-level security policies let a signing-up person insert only their own pending, non-admin membership, and only where members are allowed.
  - Partner admins read and update non-admin memberships of their organization, and add active non-admin ones.
  - The `team.manage` permission is granted to `partner_admin`.
  - Membership policies use two `SECURITY DEFINER` functions, `app_is_partner_admin` and `app_org_allows_members`. Organization policies already read memberships, so membership policies must not read organizations directly or the policies would recurse.
- **Melp's switches.** `PATCH /staff/organizations/:organizationId` changes `allowMembers` and the slug. Accepting a partner request now requires an explicit `allowMembers`.
- **Organization slugs.**
  - Every organization has a unique, lower-case subdomain label (`organization.slug`, checked by `organization_slug_format`).
  - A trigger fills it from the name on insert: `ABC Partners Ltd.` → `abc-partners-ltd`, then `-2` for the next one.
  - Reserved labels are skipped (`www`, `api`, `admin`…). A name with no usable characters becomes `partner`.
  - Existing organizations were given a slug in creation order.
- **Host-based organization resolution**, switched on by `PORTAL_BASE_DOMAIN` (API and portal; unset locally).
  - The API takes the organization from the request's host. That is the browser's `Origin` subdomain, or the `x-melp-workspace` header that the portal's server sends for a page on a subdomain.
  - The API chooses only among the signed-in person's own active memberships, so a forged host or header cannot reach another company. It finds no membership, and the portal shows the account picker.
  - On the base domain the session's chosen account applies, and the portal redirects to that organization's subdomain.
  - Switching accounts navigates to the other organization's subdomain.
- **Sessions on subdomains.** With a base domain set, Better Auth sets its cookie for the whole domain (`crossSubDomainCookies`). CORS and trusted origins accept the portal's subdomains on the portal's own scheme and port.

## Consequences

- **Emails are deferred.** Until an email provider is chosen, nobody is emailed: temporary passwords are shown once to the admin, or returned to Melp, who passes them on. The outbox is ready for these events once a provider exists.
- **Hosting.** The API must be served under the base domain so that the session cookie reaches both the API and the portal. UAT and staging need wildcard DNS and a wildcard certificate for `*.<base>`.
- **No audit yet.** Team changes (adds, role changes, accepted and declined requests) are not written to the audit log, like the staff API (ADR 0010).
- **Staff work is API-only.** Melp has no staff screen for these actions until the admin app (ADR 0007). The staff API is documented in [STAFF_API.md](../STAFF_API.md); `apps/melp-admin-test` is a temporary page for testing it.
- **Renaming an organization does not change its slug.** Melp changes the slug explicitly, and the old address then stops working.
