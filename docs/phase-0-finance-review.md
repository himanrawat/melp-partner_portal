# Commercial model: finance review brief

**Prepared:** 2026-12-07. **Status:** awaiting finance review for later commercial work; this is not a Phase 0 exit requirement. No commercial values are approved or entered.

## What is ready for review

The database has `rule_set`, `rule_version`, `rule_approval`, `calculation` and `calculation_rule` tables ([schema](../packages/db/src/schema/commercial-rules.ts)). A rule version records its author, approver, approval time, effective period, payload and schema version. Database constraints prevent the same person from being both author and approver, prevent backdating of approved versions and prevent overlapping approved periods for one rule set ([migration](../packages/db/migrations/0002_postlude.sql)). Calculation records preserve the inputs, ordered steps, result and rule versions used. The ledger foundation stores balanced, append-only postings in integer minor units ([ADR 0006](adr/0006-transactional-outbox-and-worker.md)).

This is a **data model**, not a working rules editor or finance approval workflow. Staff authentication, API commands, payload validation by rule kind, preview, rule resolution, calculation and earnings workflows are later work. The current database checks alone do not approve any business term.

## Proposed Phase 1 rule kinds

From [PHASES.md](PHASES.md#data-model-1) and [ARCHITECTURE.md §7](ARCHITECTURE.md#7-commercial-rules-how-admins-change-commission-and-pricing): commission, discount, price book, payout policy, deal policy, business calendar, attribution, rounding and guardrails. Tier policy is manual in Phase 1 and automated in Phase 2. All values remain proposed until finance approves them.

## Review requested

Finance should confirm whether the model and the Phase 1 rule-kind list cover the expected pricing, commission, discount, refund, payout and rounding decisions. Please record the reviewer, date and any changes needed below. Approval of this **model** does not approve rule values, price books or the Launch gate.

| Reviewer                  | Date | Decision and requested changes |
| ------------------------- | ---- | ------------------------------ |
| Awaiting finance reviewer | —    | Pending                        |
