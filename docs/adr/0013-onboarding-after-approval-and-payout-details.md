# 0013. Onboarding continues after approval: agreement and payout details

- **Status:** Accepted
- **Date:** 2026-12-13
- **Deciders:** Product owner

## Context

ADR 0011 made the partner application a modal that gates the workspace. The remaining steps were placeholders on a Settings › Partner setup page: an e-signature agreement, tax and bank verification, and required training. In use this had three problems:

- After Melp approved a partner, the remaining steps were on a separate page, away from the onboarding modal.
- People typed the same facts again (name, company, address).
- Training does not belong in onboarding.

The product owner asked for the following:

- Ask only what Melp doesn't already know, and fill in the rest.
- Continue onboarding in the modal once Melp approves.
- Allow payout details to be added later.
- Remove the Partner setup tab and move each part under its own page.

## Decision

- **Before approval: two screens.**
  1. "You and your company":
     - The name (split into first and last), work email (locked), company and website (from the email domain) are prefilled by the API when the application is created.
     - The country is suggested from the browser's language settings.
     - The person adds phone, role, industry and company size.
  2. "Partnership": track, optional goals, and audience and channels for affiliates only. A summary of the first screen replaces the separate Review step.
  - The Welcome screen, Department and the address fields are gone. Older drafts with removed fields still load: the API drops them.
- **After approval, in the same modal:**
  - **Agreement.** The legal name, signer name and title come from the application; the person adds the registered address and ticks "I accept". The version (`PARTNER_AGREEMENT_VERSION`) and an optional document link (`PARTNER_AGREEMENT_URL`) come from configuration. Accepting a version other than the configured one is refused. One acceptance per organization, stored in `partner_agreement`; it cannot be changed through the API.
  - **Payout details.** Account holder (from the legal name), tax ID, IBAN or account number, and SWIFT or bank code, sent for Melp to verify. Alternatively "Add later" opens the workspace with status `deferred`. Statuses in `partner_payout`: `deferred`, `in_review`, `verified`, `rejected` (with a reason). Admins and finance members send details. Only Melp staff verify or reject them. Partners see the account and tax ID masked to their last four characters; staff see them in full.
  - **Introduction video.** Optional: shown after setup when `ONBOARDING_INTRO_VIDEO_URL` is set (a video file, not a page). One button: "Go to dashboard". No state is kept for it.
- **The gate** (`onboardingRequired`, the API's access check): an admin whose organization's application is a draft, or approved while the agreement or the payout answer (details or "Add later") is missing.
- **One organization, no chooser.** When the session has not chosen an organization and the person has exactly one active membership, the API acts for it (`GET /me` reports it as active). So nobody picks from a list of one after onboarding. With two or more, the portal still asks.
- **Training** is removed from onboarding. Enablement keeps its own course states.
- **Settings › Partner setup is removed:**
  - Company details and the accepted agreement are read-only cards in Settings › Workspace.
  - Payout details (status, form, replace) are a card for admins and finance. First placed at the top of Earnings; moved to its own Settings › Payouts tab on 2026-12-13 by owner direction.
  - Home shows "Add payout details" or "Fix payout details" with a dot while details are deferred or rejected. Action Center onboarding items link there too.
- **Endpoints:**
  - Partner: `POST /onboarding/agreement`, `PUT /onboarding/payout`, `POST /onboarding/payout/later`.
  - Staff: `GET /staff/organizations/:id/setup`, `POST /staff/organizations/:id/payout/verify`, `POST /staff/organizations/:id/payout/reject` (with `reason`).
  - `GET /staff/organizations` gains `agreementAccepted` and `payoutStatus`.
  - `GET /onboarding` returns `agreement`, `payout` (null for roles that don't manage payouts) and `introVideoUrl`; submitted and approved applications include their answers.

## Consequences

- No e-signature provider and no tax forms (W-8BEN-E, W-9). The acceptance records who accepted which version and when. A provider can replace the checkbox later without changing the payout step.
- Payout details are stored in the application database, protected by row-level security, and are not encrypted at the column level. Encrypting them, or moving them to the payments provider, is still to do before live payouts.
- Melp cannot yet publish a new agreement version and ask existing partners to accept it. Changing `PARTNER_AGREEMENT_VERSION` affects only organizations that haven't accepted yet.
- Organizations approved before this change are asked for the agreement and payout answer the next time their admin opens the portal.
- Staff decisions on payout details are not audited yet, like the rest of the staff API (ADR 0010).
