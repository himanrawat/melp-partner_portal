# 0011. The partner application gates the workspace

- **Status:** Accepted; the form, the steps after approval and Partner setup changed in [0013](0013-onboarding-after-approval-and-payout-details.md)
- **Date:** 2026-12-13
- **Deciders:** Product owner

## Context

After sign-up (ADR 0010) a new partner must tell Melp about themselves, their company and the partnership they want before the workspace opens ([PARTNER_ACCESS_PLAN.md](../PARTNER_ACCESS_PLAN.md), Phase 2). A self-registered partner should be able to do this while Melp reviews the request; a partner Melp created should do it right after choosing their own password. The portal already had the application form and a draft contract for it (`OnboardingResponse`, B-2).

## Decision

- **One application per organization** (`partner_application`), created as a draft when the organization is: prefilled with the work email and company name the person already gave. States: `draft` → `submitted` → `approved`. A database check keeps complete answers and the track present exactly when submitted.
- **Who writes it.** Only the organization's partner admin, pending or active, through a new transaction kind, `partner_applicant`, and only while it is a draft. Active members read its progress (`partner_member`). Melp staff read and approve it. Nobody deletes one. These are row-level security policies; the API's queries do not widen them.
- **Approval follows the partner's acceptance.** Melp's acceptance (ADR 0010) approves a submitted application; an application submitted after acceptance is approved as it is submitted. A pending admin can never write `approved`.
- **The gate.** `GET /me` reports `onboardingRequired`: the person administers an organization whose application is still a draft. The API's access check refuses partner data until it is sent, after the approval and temporary-password checks. The portal's order is: closed → change password → onboarding → waiting → workspace.
- **Endpoints**, now published: `GET /onboarding`, `PUT /onboarding/application` (draft), `POST /onboarding/application/submit`; staff: `GET /staff/organizations/:organizationId/application`, and `applicationStatus` on each partner request. Drafts accept only the form's own fields, each at most `ANSWER_MAX` characters.
- **Open tracks** come from configuration, `ONBOARDING_TRACKS` (all public tracks when unset). Submitting a closed track is refused.
- **The contract** `onboarding.ts` moves out of `draft/`; the draft index re-exports it so existing imports keep working.

## Consequences

- Agreement, tax and bank verification and training remain B-2 work. Until then `GET /onboarding` reports them `locked` (training `unavailable`), never done, and Settings › Partner setup says so.
- Organizations created before this change have no application row: nobody there is asked to onboard, and an admin who opens the application starts one.
- Melp cannot yet ask for changes or reject an application on its own; declining the partner (ADR 0010) closes the account instead.
- Staff reads of applications are not audited yet, like the rest of the staff API (ADR 0010).
