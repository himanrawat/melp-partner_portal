# Partner access: sign-up, approval, onboarding and workspaces

**Audience:** developers and AI agents building partner access. **Status:** Phase 1 built 2026-12-12; Phases 2 and 3 built 2026-12-13. Partner emails wait for an email provider.
**Design:** the clickable flows are in the *Partner sign-up flows* canvas (claude.ai artifact `WpHHewPoQ8Qc1yeXumscnM`). The UI follows the Corbel template (`/templates/corbel`, `src/components/corbel/`).

## The three ways a partner arrives

1. **Website form.** The partner fills in the form on Melp's website. Someone from Melp contacts them and creates their portal account. The partner gets a temporary password, signs in, chooses their own password, completes onboarding and lands on the dashboard.
2. **Portal sign-up.** The partner creates an account in the portal. Until Melp accepts the request they can complete onboarding but never reach the dashboard; they see a waiting screen. Declined: the account is closed. Accepted: the dashboard, or onboarding first if it isn't finished.
3. **Melp reaches out.** Melp contacts the partner first. Once Melp creates the account it continues exactly as flow 1.

## Rules

- **One company domain, one workspace.** A work-email domain (`abc.com`) belongs to one organization. Public email domains (gmail.com, outlook.com…) are never grouped: each such person is their own organization.
- **The first person is the organization's first user.** When Melp accepts the request, Melp decides whether the organization may have more members. If it may, Melp makes the first person its admin.
- **A second sign-up from a taken domain:**
  - members not allowed: "Your company already has an account. Contact Melp.";
  - members allowed (Phase 3): a join request that the organization's admin, or Melp, accepts or declines.
- **Admins create basic users** (Phase 3). These users get a temporary password too and choose their own at first sign-in.
- **Melp can do anything:** accept, decline, change "may add members", change roles, create partners.
- **Each organization gets a unique subdomain** from its name (`abc.melppartner.com`, Phase 3). Two organizations never share one. The base domain is configuration, set up for UAT and staging; locally everything runs on one address.
- **The lock is on the server.** Until a partner is approved, has its own password and (from Phase 2) has finished onboarding, every portal page shows the waiting, change-password or onboarding screen, and the API refuses partner data. The portal never sends the real dashboard to such a session, so editing the page in dev tools reveals nothing.

## Phase 1: accounts, approval and the access gate (built)

| Area | What |
|---|---|
| Database | `organization.email_domain` (unique; null for public domains), `organization.allow_members`; `auth_user.must_change_password`; membership status `pending`. RLS policies let a self-registering user create only their own pending organization and membership (`app.actor_kind = 'partner_signup'`), and let Melp staff (`melp_staff`) read and change organizations and memberships. |
| API: sign-up | `POST /sign-up` (public): name, work email, company, password. Refuses a taken company domain (409, `details[0].path = "email"` with reason `company_has_account`). Creates the user (pending), a pending organization and membership, and signs the person in. Better Auth's own `/api/auth/sign-up/email` is disabled. |
| API: sign-in | Better Auth refuses a session for a declined account (`ACCOUNT_CLOSED`, 403). |
| API: gate | Organization-scoped requests need an approved account with its own password (`IdentityService.tenantContext`). `GET /me` reports `approvalStatus` and `mustChangePassword`. `POST /me/password` changes the password and clears the temporary-password flag. |
| API: Melp staff | `GET /staff/partner-requests`, `POST /staff/partner-requests/:userId/accept` (`allowMembers`, `role`), `POST /staff/partner-requests/:userId/decline`, `POST /staff/partners` (flows 1 and 3: creates an approved partner with a temporary password, returned once). Authenticated with a bearer token (`MELP_STAFF_API_TOKEN`) until staff sign-in is designed (ADR 0010). |
| Portal | Sign-up asks for the company and explains a taken domain; sign-in explains a closed account; a change-password page for temporary passwords; the workspace gate shows the waiting or closed screen over a decorative background, never the real dashboard. |

## Phase 2: onboarding (built; ADR 0011)

| Area | What |
|---|---|
| Database | `partner_application`: one per organization, created as a prefilled draft with the organization; `draft` → `submitted` → `approved`. Only the organization's admin (pending or active, `partner_applicant` transactions) edits it while it is a draft; active members read it; Melp staff read and approve it. |
| API | `GET /onboarding`, `PUT /onboarding/application`, `POST /onboarding/application/submit` (published). `GET /me` reports `onboardingRequired`; the access check refuses partner data until the application is sent. Melp's acceptance approves a submitted application; one submitted after acceptance is approved at once. Staff: `GET /staff/organizations/:organizationId/application` and `applicationStatus` on partner requests. Open tracks from `ONBOARDING_TRACKS`. |
| Portal | The gate order is closed → change password → onboarding → waiting → workspace. Onboarding is a modal that can't be closed, over the blurred empty Home; "Save and sign out" saves first. Since ADR 0013 it has two screens with answers prefilled; see Phase 2b. |
| Still to do | Melp asking for changes to an application. |

## Phase 2b: agreement and payout details (built; ADR 0013)

| Area | What |
|---|---|
| Database | `partner_agreement` (one acceptance per organization: version, legal name, registered address, signer) and `partner_payout` (`deferred`, `in_review`, `verified`, `rejected`). The accepted admin accepts; admins and finance send details; only Melp staff verify or reject. |
| API | `POST /onboarding/agreement`, `PUT /onboarding/payout`, `POST /onboarding/payout/later`. `onboardingRequired` stays true for an approved admin until the agreement and a payout answer exist. Staff: `GET /staff/organizations/:id/setup`, `POST …/payout/verify`, `POST …/payout/reject`. Configuration: `PARTNER_AGREEMENT_VERSION`, `PARTNER_AGREEMENT_URL`, `ONBOARDING_INTRO_VIDEO_URL`. |
| Portal | Application in two screens (you and your company; partnership with a summary), prefilled from sign-up. After approval, the modal asks for the agreement, then payout details or "Add later", then shows the intro video if configured. Settings › Partner setup is gone: company and agreement are in Settings › Workspace; payout details are in Settings › Payouts; Home reminds about deferred or rejected details. Training is not part of onboarding. |
| Still to do | An e-signature provider and webhook (provider not chosen), tax forms (country rules undecided), encrypting payout details, asking partners to accept a new agreement version. Files and signed document access wait for a storage decision; onboarding emails wait for an email provider. Staff changes are audited as `staff_token` until staff sign-in identifies people. |

## Phase 3: members, join requests and subdomains (built; ADR 0012)

| Area | What |
|---|---|
| Database | `organization.slug`: unique subdomain label, filled from the name by a trigger (`abc-partners-ltd`, then `-2`; reserved labels skipped). Row-level security lets a same-domain sign-up create only its own pending, non-admin membership where members are allowed. It also lets partner admins read, accept, decline and add non-admin members of their organization. The `team.manage` permission is granted to `partner_admin`. |
| API: join requests | `POST /sign-up` with a taken domain: a join request when the organization allows members, otherwise "your company already has an account". `GET /me` reports `joinRequest`. The admin calls `POST /team/join-requests/:membershipId/accept` (with a basic role) or `/decline`. Melp uses the same staff accept and decline endpoints, which report `kind: "join"`. |
| API: members | `GET /team` returns members, join requests and `allowMembers`. `POST /team/members` adds a basic user on the organization's own domain with a temporary password, returned once. `PATCH /team/members/:membershipId` changes a basic role. Staff: `PATCH /staff/organizations/:organizationId` (`allowMembers`, `slug`) and `PATCH /staff/organizations/:organizationId/members/:userId` (role, status). Accepting a partner now requires `allowMembers`. |
| Subdomains | Switched on by `PORTAL_BASE_DOMAIN` (API and portal). The API resolves the organization from the `Origin` subdomain or the portal server's `x-melp-workspace` header, only among the person's own memberships. The session cookie is set for the whole base domain. The portal redirects the base domain to the organization's subdomain, and switching accounts changes host. |
| Portal | Team: requests to join (role, accept, decline), members with basic roles, and Add member. Add member shows the temporary password once, with Copy. When members are not allowed, a note says to contact Melp. A join request shows its own waiting screen naming the company. Home's Team card counts join requests. |
| Still to do | Emails for each step (temporary password, accepted, declined, join request) through the outbox once the email provider is chosen. Until then the API returns temporary passwords once, to the admin or to Melp. Audit of team changes. Melp's staff screens (admin app, ADR 0007). |
