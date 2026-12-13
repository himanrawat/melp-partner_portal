import type { ActionsResponse } from "@melp/contracts/draft";

/*
 * DEVELOPMENT FIXTURES — never imported by production code. Only the Home dev
 * preview (loaded when NODE_ENV is not "production") uses them. Companies and
 * people are fictional (PRODUCT.md §Evidence on Hand). The CI build check
 * (scripts/check-no-dev-fixtures.mjs) fails if this marker reaches a
 * production build.
 */
export const DEV_FIXTURE_MARKER = "melp-dev-fixture:do-not-ship";

const DAY = 86_400_000;

/** A populated Action Center, dated relative to `now` so deadlines stay plausible. */
export function sampleActions(now: Date): ActionsResponse {
  const at = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
  return {
    refreshedAt: new Date(now.getTime() - 2 * 60_000).toISOString(),
    items: [
      {
        id: "0b6f3c1e-2d4a-4e8b-9c1d-3e5f7a9b1c01",
        type: "enablement.training_incomplete",
        module: "enablement",
        kind: "recommended",
        owner: { kind: "role", role: "partner_admin" },
        dueAt: null,
        createdAt: at(-6),
        params: { people: 2 },
      },
      {
        id: "1c7a4d2f-3e5b-4f9c-8d2e-4f6a8b0c2d02",
        type: "deals.awaiting_decision",
        module: "deals",
        kind: "waiting",
        owner: { kind: "melp", name: "Arjun Mehta" },
        dueAt: at(2),
        createdAt: at(-1),
        params: { dealId: "6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", customer: "Harbourline Logistics" },
      },
      {
        id: "2d8b5e3a-4f6c-4a0d-9e3f-5a7b9c1d3e03",
        type: "earnings.tax_form_renewal",
        module: "earnings",
        kind: "required",
        owner: { kind: "role", role: "partner_finance" },
        dueAt: at(9),
        createdAt: at(-3),
        params: {},
      },
      {
        id: "3e9c6f4b-5a7d-4b1e-8f4a-6b8c0d2e4f04",
        type: "deals.protection_expiring",
        module: "deals",
        kind: "required",
        owner: { kind: "you" },
        dueAt: at(4),
        createdAt: at(-2),
        params: { dealId: "7b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e", customer: "Quayside Studios" },
      },
      {
        id: "4f0d7a5c-6b8e-4c2f-9a5b-7c9d1e3f5a05",
        type: "onboarding.verification_needed",
        module: "onboarding",
        kind: "required",
        owner: { kind: "role", role: "partner_admin" },
        dueAt: null,
        createdAt: at(-8),
        params: {},
      },
    ],
  };
}
