# 0002. Commercial terms are versioned data

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Product owner; reviewed by Claude and Codex CLI over three rounds

## Context

All rates, prices and payout and deal policies are proposed, pending finance, and will change after launch. Melp admins must change them without a deploy, while money stays exact, auditable and partner-isolated.

## Decision

Commercial values live in `commercial-rules` as rule sets with immutable, effective-dated versions, approved by someone other than the author. Calculation types and the precedence between scopes (deal, partner, tier, track, program) stay in code. Each calculation stores every rule version it used. Full design: [ARCHITECTURE.md §7](../ARCHITECTURE.md#7-commercial-rules-how-admins-change-commission-and-pricing).

## Consequences

- No business number may appear in code; reviewers block it.
- Phase 1 must build the rules editor, approval flow and impact preview.
- Finance must decide lock points, approval rights and FX policy before launch.
- Adding a new kind of calculation is an engineering change with tests.
