# Melp staff API

**Audience:** developers connecting Melp's admin portal to the partner portal's API. This API is how Melp reviews partners and manages their organizations. The machine-readable contract is [`packages/contracts/openapi/openapi.json`](../packages/contracts/openapi/openapi.json); every path below is in it, with request and response schemas.

Background: [ADR 0010](adr/0010-partner-access-and-approval.md) (sign-up and approval), [ADR 0011](adr/0011-partner-application-onboarding.md) (the partner application), [ADR 0012](adr/0012-members-join-requests-and-subdomains.md) (members, join requests, subdomains), [ADR 0013](adr/0013-onboarding-after-approval-and-payout-details.md) (agreement and payout details), [PARTNER_ACCESS_PLAN.md](PARTNER_ACCESS_PLAN.md) (the three partner flows).

## Authentication

Every `/staff/*` request sends a bearer token:

```http
Authorization: Bearer <MELP_STAFF_API_TOKEN>
```

- The API reads the token from its `MELP_STAFF_API_TOKEN` environment variable (repository `.env`). Without it, every staff request is refused.
- A missing or wrong token returns `401 unauthenticated`.
- Call the API from your server, never from a browser: the token gives full staff access. This token stays until staff sign-in is designed (ADR 0010).
- Generate a token per environment: `openssl rand -base64 32`.

Local base URL: `http://localhost:3002`. In the examples, `$API` is the base URL and `$TOKEN` the token.

## Errors

Every non-2xx response has the same body:

```json
{
  "error": {
    "code": "not_found",
    "message": "There is no pending partner request for this person.",
    "requestId": "…",
    "details": [{ "path": "slug", "message": "…" }]
  }
}
```

`details` is present only for field problems. Show `message`; branch on `code`.

| Status | `code`                | When                                                                                                           |
| ------ | --------------------- | -------------------------------------------------------------------------------------------------------------- |
| 400    | `validation_failed`   | Body or path parameter invalid; `details` names the field.                                                     |
| 401    | `unauthenticated`     | Missing or wrong staff token.                                                                                  |
| 404    | `not_found`           | No such request, organization, membership or application, or no payout details to decide on.                   |
| 409    | `conflict`            | Email already has an account (`path: email`), or the subdomain belongs to another organization (`path: slug`). |
| 409    | `company_has_account` | Creating a partner whose company email domain already has an organization.                                     |

## The flows, step by step

**A partner signs up in the portal (flow 2).**

1. The person signs up; they appear in `GET /staff/partner-requests` with `kind: "partner"`. They can fill in the partner application meanwhile (`applicationStatus` goes `draft` → `submitted`).
2. Read the application: `GET /staff/organizations/{organizationId}/application`.
3. Accept with `allowMembers` (required) and optionally a role, or decline. Declining closes the account and signs the person out.
4. On their next visit the admin accepts the partner agreement and sends payout details, or chooses "Add later" (ADR 0013). Then the workspace opens.

**Melp creates the partner (website form, flow 1; outreach, flow 3).**

1. `POST /staff/partners` returns a temporary password once. Send it to the person yourself; the API sends no emails yet.
2. They sign in, choose their own password and fill in the application, which is approved as they submit it. Then they accept the agreement and send payout details or choose "Add later", and the workspace opens.

**Payout details.**

1. `GET /staff/organizations` shows `payoutStatus`: `deferred` (put off), `in_review` (waiting for you), `verified`, `rejected`.
2. Read the details in full: `GET /staff/organizations/{organizationId}/setup`.
3. Verify, or reject with a reason the partner sees on their Earnings page. A partner can send new details at any time; they go back to `in_review`.

**A colleague signs up with the same company domain.**

- Members allowed: a join request (`kind: "join"`). The organization's admin accepts or declines it on their Team page, or you do it here with the same accept and decline endpoints.
- Members not allowed: the sign-up is refused with "your company already has an account, contact Melp". To let them in, set `allowMembers: true` on the organization and ask them to sign up again.

**Managing an organization.** List organizations, open one's members, change `allowMembers` or the subdomain, and change any active member's role (admin included; partner admins can't make or remove admins).

## Endpoints

### `GET /staff/partner-requests`

People waiting for Melp, oldest first.

```bash
curl -s "$API/staff/partner-requests" -H "Authorization: Bearer $TOKEN"
```

```json
{
  "requests": [
    {
      "userId": "…",
      "name": "Raj Patel",
      "email": "raj@brightpath.com",
      "organizationId": "…",
      "organizationName": "Brightpath Systems",
      "emailDomain": "brightpath.com",
      "requestedAt": "2026-12-13T09:00:00.000Z",
      "applicationStatus": "submitted",
      "kind": "partner"
    }
  ]
}
```

`kind`: `partner` (a new organization's first person) or `join` (asking to join an existing one). `emailDomain` is null for a public email domain. `applicationStatus` is null for a join request's organization only if it predates applications.

### `POST /staff/partner-requests/{userId}/accept` → `204`

```bash
curl -s -X POST "$API/staff/partner-requests/$USER_ID/accept" -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" -d '{"allowMembers": true, "role": "partner_admin"}'
```

| Field          | Partner request                                       | Join request                       |
| -------------- | ----------------------------------------------------- | ---------------------------------- |
| `allowMembers` | **Required.** May the organization have more members? | Ignored.                           |
| `role`         | Optional; default `partner_admin`.                    | Optional; default `partner_sales`. |

Roles: `partner_admin`, `partner_sales`, `partner_finance`, `partner_marketing`. Accepting a partner also approves its submitted application. Errors: `400` (no `allowMembers` for a partner), `404` (no pending request for this person).

### `POST /staff/partner-requests/{userId}/decline` → `204`

Closes the account and ends its sessions. For a join request, the organization is untouched. `404` if nothing is pending.

### `POST /staff/partners` → `200`

Creates an approved partner whose first sign-in asks for a new password.

```bash
curl -s -X POST "$API/staff/partners" -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"name": "Dana Okafor", "email": "dana@brightpath.com", "company": "Brightpath Systems", "allowMembers": true}'
```

```json
{ "userId": "…", "organizationId": "…", "temporaryPassword": "39aD1iBjHxl5eidAYZiGxkqW" }
```

`role` is optional (default `partner_admin`). The temporary password is returned only here and never again. Errors: `409 conflict` (email has an account), `409 company_has_account` (domain taken).

### `GET /staff/organizations`

Every organization, newest first.

```json
{
  "organizations": [
    {
      "id": "…",
      "name": "Brightpath Systems",
      "slug": "brightpath-systems",
      "emailDomain": "brightpath.com",
      "allowMembers": true,
      "createdAt": "…",
      "memberCount": 3,
      "pendingCount": 1,
      "applicationStatus": "approved",
      "agreementAccepted": true,
      "payoutStatus": "in_review"
    }
  ]
}
```

`memberCount` counts active members; `pendingCount` counts pending memberships (a new partner's request or join requests). `payoutStatus` is null until the admin sends details or chooses "Add later".

### `GET /staff/organizations/{organizationId}/members`

The organization and everyone with a membership, oldest first, pending and removed included.

```json
{
  "organization": {
    "id": "…",
    "name": "Brightpath Systems",
    "slug": "brightpath-systems",
    "emailDomain": "brightpath.com",
    "allowMembers": true
  },
  "members": [
    {
      "membershipId": "…",
      "userId": "…",
      "name": "Lee Hart",
      "email": "lee@brightpath.com",
      "role": "partner_marketing",
      "status": "active",
      "approvalStatus": "approved",
      "mustChangePassword": true,
      "createdAt": "…"
    }
  ]
}
```

`status`: `pending` (waiting), `active`, `removed` (declined). `approvalStatus` is the person's account: `pending`, `approved`, `rejected` (closed). `mustChangePassword`: still on a temporary password. `404` for an unknown organization.

### `GET /staff/organizations/{organizationId}/application`

The partner application: `status` (`draft`, `submitted`, `approved`), the saved `draft`, the submitted `answers` (null until submitted), and `savedAt`, `submittedAt`, `decidedAt`. `404` if the organization has none.

### `GET /staff/organizations/{organizationId}/setup`

The accepted partner agreement and the payout details in full. Each is null until there is one.

```json
{
  "agreement": {
    "version": "2026.1",
    "legalName": "Brightpath Systems Ltd",
    "address": "1 Market Street",
    "city": "London",
    "postalCode": "N1 1AA",
    "signerName": "Raj Patel",
    "signerTitle": "Head of partnerships",
    "acceptedAt": "…"
  },
  "payout": {
    "status": "in_review",
    "taxId": "GB123456789",
    "holder": "Brightpath Systems Ltd",
    "account": "GB29NWBK60161331926819",
    "bankCode": "NWBKGB2L",
    "submittedAt": "…",
    "decidedAt": null,
    "reason": null
  }
}
```

The account is stored without spaces or hyphens, in capitals. For `deferred` the detail fields are null. `404` for an unknown organization.

### `POST /staff/organizations/{organizationId}/payout/verify` → `204`

```bash
curl -s -X POST "$API/staff/organizations/$ORG_ID/payout/verify" -H "Authorization: Bearer $TOKEN"
```

Marks the sent details verified. `404` if no details were sent (none yet, or only "Add later").

### `POST /staff/organizations/{organizationId}/payout/reject` → `204`

```bash
curl -s -X POST "$API/staff/organizations/$ORG_ID/payout/reject" -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" -d '{"reason": "The account holder does not match the company name."}'
```

`reason` (1–500 characters) is shown to the partner. `400` without a reason, `404` as for verify.

### `PATCH /staff/organizations/{organizationId}` → `200`

Allow or stop more members, or change the subdomain. Send at least one field.

```bash
curl -s -X PATCH "$API/staff/organizations/$ORG_ID" -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"allowMembers": false, "slug": "brightpath"}'
```

Returns the organization (`id`, `name`, `slug`, `emailDomain`, `allowMembers`). A slug is one lower-case DNS label: letters, digits and inner hyphens, at most 63 characters. The old address stops working at once. Errors: `400` (bad slug, empty body), `404`, `409` (slug taken).

### `PATCH /staff/organizations/{organizationId}/members/{userId}` → `204`

```bash
curl -s -X PATCH "$API/staff/organizations/$ORG_ID/members/$USER_ID" -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" -d '{"role": "partner_finance"}'
```

Changes an active member's role, admin included. `404` if the person is not an active member.

## Not yet in the API

- **Emails:** no email is sent for any step until an email provider is chosen. Pass on temporary passwords and decisions yourself.
- **Staff identity in audit:** consequential staff changes are recorded as `staff_token`; the shared token cannot identify the individual staff member. Replace it with a staff user ID when staff sign-in exists.
- **Staff sign-in:** the shared token stands in for per-person staff accounts.
- **New agreement versions:** there is no endpoint to ask partners who already accepted to accept a new version.

## Test page

`apps/melp-admin-test` is a temporary page that calls every endpoint above, to test the flows before the admin portal is connected. See its [README](../apps/melp-admin-test/README.md). It is removed once the admin portal uses this API.
