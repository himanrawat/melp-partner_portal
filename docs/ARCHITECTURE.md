# Melp App Partner Portal — system design

**Status:** draft for Phase 0 review, 5 December 2026. **Audience:** engineers joining the project, the product owner, and security and finance reviewers.

This document explains how the portal is built and why. It covers the main parts of the system, how a request flows through them, and how the hard parts are kept correct: keeping partners apart, handling money, and letting Melp's admins change commission and pricing without a code change. For where code goes and how to write it, read [CODE_STRUCTURE.md](CODE_STRUCTURE.md). For what is built when, read [PHASES.md](PHASES.md).

> Anything marked **Open** is not decided. Do not build around a guess; the owner is named in [§17](#17-open-decisions).

## 1. What the system must get right

These drivers decide most design choices below. When two goals conflict, the higher one wins.

| #   | Driver                                      | What it means in practice                                                                                            |
| --- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1   | **Partners never see each other's data**    | Checked in the API _and_ enforced again by PostgreSQL row-level security (RLS).                                      |
| 2   | **Money is exact and traceable**            | Integer minor units, an append-only ledger, idempotent payouts, every amount traceable to the rule that produced it. |
| 3   | **Commercial terms are data, not code**     | Admins change rates, prices and policies through a versioned, approved workflow. No deploy needed.                   |
| 4   | **Every consequential action is auditable** | Who did what, for which organization, when, and why.                                                                 |
| 5   | **Deploys never take the portal down**      | Immutable builds, rolling releases, backward-compatible database changes.                                            |
| 6   | **Accessible in 8 locales**                 | WCAG 2.1 AA, right-to-left Arabic, locale-aware dates, numbers and currency.                                         |
| 7   | **Ready for AI later**                      | Typed, permission-checked commands and document metadata now, so AI can reuse them in Phase 3.                       |

## 2. System context

Who and what the portal talks to.

```mermaid
flowchart LR
  partner["Partner staff<br/>(admin, sales, finance, marketing)"]
  melp["Melp staff<br/>(channel, finance, brand, program admin)<br/>via the existing Melp admin app"]
  system["Melp App Partner Portal"]
  idp["Identity providers<br/>Google, Microsoft, Melp OIDC"]
  crm["Melp CRM<br/>(manual in Phase 1, sync in Phase 2)"]
  esign["E-signature<br/>(Open)"]
  email["Email<br/>(Open)"]
  payout["Payout provider<br/>(Open: Tipalti or Stripe Connect)"]
  melpapp["Melp App<br/>shared workspaces"]

  partner --> system
  melp --> system
  system --> idp
  system --> crm
  system --> esign
  system --> email
  system --> payout
  system --> melpapp
```

## 3. Containers

The portal is one TypeScript monorepo that produces separately deployed processes.

```mermaid
flowchart TB
  subgraph clients["Browsers"]
    pb["Partner browser"]
    mb["Melp staff browser"]
  end
  portal["apps/portal<br/>Next.js — partner UI"]
  admin["Melp admin app<br/>existing, separate project (ADR 0007)"]
  api["apps/api (HTTP process)<br/>NestJS — all business logic"]
  worker["apps/api (worker process)<br/>same code, runs queued and scheduled jobs"]
  pg[("PostgreSQL<br/>source of truth")]
  redis[("Redis<br/>BullMQ queues, short-lived cache")]
  s3[("S3<br/>files, signed URLs")]

  pb --> portal
  mb --> admin
  portal -->|HTTPS, typed contracts| api
  admin -->|HTTPS, typed contracts| api
  api --> pg
  api --> redis
  api --> s3
  worker --> pg
  worker --> redis
  worker --> s3
```

| Container                 | Responsibility                                                                                                                                                                                                  | Must not                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `apps/portal`             | Partner screens, rendering, i18n, form UX.                                                                                                                                                                      | Read the database, hold business rules, or decide permissions.                                                           |
| Melp admin app (external) | Melp staff work, including commercial-rules management, and checking that the API and portal behave correctly. An existing application outside this repository ([ADR 0007](adr/0007-admin-app-is-external.md)). | Be trusted by the API. It is one more API client; staff endpoints are authorized in the API and database like any other. |
| `apps/api` HTTP           | Authentication, authorization, validation, business rules, transactions, audit.                                                                                                                                 | Trust anything the browser says about role or organization.                                                              |
| `apps/api` worker         | Outbox relay, notifications, deadline checks, eligibility, payout preparation, processing of stored provider events.                                                                                            | Be the record of anything; it only acts on database state. Expose a public HTTP endpoint.                                |
| PostgreSQL                | All durable state: records, ledger, rule versions, audit, outbox.                                                                                                                                               | —                                                                                                                        |
| Redis                     | Job delivery and disposable cache.                                                                                                                                                                              | Hold data whose loss changes a business outcome.                                                                         |

The HTTP and worker processes come from the same codebase so they share modules, but they scale and deploy as separate services. The security boundary is the API plus the database, never the frontend.

## 4. Inside the API: modules

The API is a **modular monolith**: one deployable, split into NestJS feature modules that each own one business area and its tables. A module's public interface is the set of providers it lists in its NestJS `exports`; another module imports that NestJS module and injects an exported provider, or reacts to its domain events. Nothing else crosses the boundary. This keeps the code easy to split later without paying for microservices now. ([NestJS modules](https://docs.nestjs.com/modules))

| Module                                                                | Owns                                                                                                 | Phase                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------- |
| `identity`                                                            | Sessions, identity links, invites.                                                                   | 0                     |
| `organizations`                                                       | Organizations, memberships, roles, permission grants.                                                | 0                     |
| `audit`                                                               | Audit events (append-only).                                                                          | 0                     |
| `commercial-rules`                                                    | Rate cards, price books, payout and deal policies, business calendars, their versions and approvals. | 0 design, 1 build     |
| `onboarding`                                                          | Applications, agreements, verifications, training gates.                                             | 1                     |
| `deals`                                                               | Deal registrations, referrals, decisions, protection, workspace links.                               | 1                     |
| `customers`                                                           | Pilot reseller customer visibility.                                                                  | 1                     |
| `quotes-orders`                                                       | Quotes, manual orders; self-serve orders in Phase 2.                                                 | 1                     |
| `ledger`                                                              | Accounts, journal entries, postings, commission calculations.                                        | 1                     |
| `payouts`                                                             | Eligibility, payout batches, provider reconciliation.                                                | 1 manual, 2 automated |
| `enablement`                                                          | Courses, completions, certifications.                                                                | 1                     |
| `brand`                                                               | Brand assets, requests, decisions, revocations.                                                      | 1                     |
| `affiliates`                                                          | Affiliate links and attribution.                                                                     | 1                     |
| `support`                                                             | Support cases.                                                                                       | 1                     |
| `notifications`                                                       | Email and in-app notices, Action Center items.                                                       | 1                     |
| `files`                                                               | Document metadata, signed access.                                                                    | 1                     |
| `hierarchy`, `provisioning`, `mdf`, `crm-sync`, `tiers`, `api-access` | Phase 2 capabilities.                                                                                | 2                     |
| `marketplace`, `developer`, `directory`, `co-sell`, `search`          | Phase 3 capabilities.                                                                                | 3                     |

Dependency direction is one-way: a module may depend on `commercial-rules`, `organizations` and `audit`, but those never depend back on business modules. `ledger` depends on nothing except shared primitives. Business modules never post to it directly: they write an outbox event, and the worker's ledger service posts the journal (§8).

## 5. How a request flows

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant P as Portal (Next.js server)
  participant A as API
  participant D as PostgreSQL
  B->>P: Page or form action
  P->>A: HTTPS request with session cookie / token
  A->>A: Authenticate session (Better Auth)
  A->>A: Resolve acting user + active organization from membership
  A->>A: Validate input with shared Zod contract
  A->>A: Check action permission for the role
  A->>D: BEGIN
  A->>D: Set tenant context (one SET LOCAL per setting)
  A->>D: Load record (RLS filters every row)
  A->>A: Check record-level policy on the loaded record
  A->>D: Business writes on the same connection
  A->>D: Insert audit_event and outbox_event in same transaction
  A->>D: COMMIT
  A-->>P: Typed response (or typed error)
  P-->>B: Rendered result
```

Key rules:

- The organization comes from the user's verified membership, never from a request field the user can change.
- The API connects to PostgreSQL as a **non-owner application role**. Table owners bypass RLS, so the app must never use one.
- Per-request settings (`app.user_id`, `app.org_id`, `app.actor_kind`) are each set with `SET LOCAL` (or `set_config(..., true)`) inside the transaction, so they end with it and cannot leak to the next request on a pooled connection. Every database read in the use case runs on that same transaction's connection. ([PostgreSQL SET](https://www.postgresql.org/docs/17/sql-set.html))
- Melp staff acting on a partner's behalf are recorded with both identities: the Melp actor and the target organization.

## 6. Identity, tenancy and permissions

**Sign-in.** Phase 0 starts with email and password through Better Auth, on its own database login `melp_auth`; the API adds `/me` and the active-organization switch ([ADR 0008](adr/0008-phase-0-email-password-login.md)). Better Auth later handles Google and Microsoft. Melp identity is used through OIDC if compatible (**Open**). WorkOS is added only if partners need enterprise SSO.

**Tenancy model.** Every partner-owned row has an `organization_id`. RLS policies compare it with `current_setting('app.org_id')`. Melp staff use separate policies tied to their Melp role and an audited reason.

**Permissions.** Roles are bundles of named permissions (for example `deals.register`, `deals.decide`, `commercial_rules.approve`). Code checks permissions, never role names, so roles can change without code changes. Two kinds of check apply:

1. **Can this role do this action?** (role-based)
2. **Can this user touch this record?** (record ownership, explicit grants such as distributor assignment consent in Phase 2)

**Session and request bodies (Phase 0 task).** Better Auth's NestJS integration turns off Nest's built-in body parser, while provider webhooks need the exact raw bytes to verify signatures. Phase 0 chooses and tests route-specific body parsing: Better Auth's routes get the format its adapter needs, webhook routes keep the raw signed bytes, and all other routes get parsed JSON validated by Zod. Phase 0 also documents how the Next.js server forwards the session cookie to the API. ([Better Auth: NestJS](https://better-auth.com/docs/integrations/nestjs), [NestJS: raw body](https://docs.nestjs.com/faq/raw-body))

Separation of duties is enforced in code and in the database: the person who submits a quote, payout batch or rule change cannot approve it.

**What the database can and cannot protect.** The API sets `app.org_id` and supplies user IDs such as `created_by` and `approved_by`. So RLS and database checks protect against **application bugs** (a missing filter, a guessed ID, a skipped check), not against a fully compromised API process; authentication and the audit log defend against forged identities. Money gets one more layer: the API's login cannot post to the ledger at all (§8).

## 7. Commercial rules: how admins change commission and pricing

This is the part of the system that makes commercial terms dynamic. All rates in [PHASES.md](PHASES.md) are **proposed, pending finance**; this design lets finance enter, approve and later change them without engineering work.

### 7.1 What is configurable

| Rule kind                                | Examples (all values proposed, pending finance)                                                           | Phase           |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------- |
| Commission schedule                      | Affiliate stepped % of first-12-month net collected revenue; referral one-time %.                         | 1               |
| Discount schedule                        | Reseller discount by tier; registered-deal bonus points; overall cap.                                     | 1               |
| Price book                               | Products, plans, list prices per currency.                                                                | 1               |
| Payout policy                            | Minimum payout and carry-forward, payout cadence (the worker derives due runs from it), refund hold days. | 1               |
| Deal policy                              | Response target in business days, protection days, extension days, maximum extensions.                    | 1               |
| Business calendar                        | Time zone and holidays used for business-day deadlines.                                                   | 1               |
| Attribution policy                       | Affiliate attribution window.                                                                             | 1               |
| Tier policy                              | Tier thresholds per motion, review cycle.                                                                 | 2 (manual in 1) |
| Distributor pool, wholesale, MDF budgets | Two-level pool split, wholesale margin, MDF allocation.                                                   | 2               |
| Rounding policy                          | Rounding mode (for example half-up or half-even) and where rounding happens (per line or per total).      | 1               |

**What admins control:** the numbers, caps, rounding policy, lock event and payout cadence, and which calculation type each rule uses, chosen from a fixed list.

**What stays in code:**

- The **calculation types** themselves: how a percentage, stepped rate, fixed amount, or "base plus bonus with cap" is computed. A type names its own components and the order they combine in, so stacking is explicit in the type an admin picks. Adding a new type is an engineering change with tests.
- **Validation** of every payload.
- **Precedence between scopes** (§7.4): most specific wins. This is fixed on purpose: if admins could reorder scopes, the outcome would depend on two settings interacting, which is hard to preview and audit.

There is no formula language or general rules engine: these are hard to test, hard to audit, and the program does not need one.

### 7.2 The model

```mermaid
erDiagram
  RULE_SET ||--o{ RULE_VERSION : "has versions"
  RULE_VERSION ||--o{ RULE_APPROVAL : "approved by"
  RULE_VERSION }o--|| AGREEMENT : "partner override cites"
  CALCULATION ||--o{ CALCULATION_RULE : "used"
  RULE_VERSION ||--o{ CALCULATION_RULE : "applied in"
  CALCULATION ||--o{ LEDGER_POSTING : "produces"

  RULE_SET {
    uuid id
    text kind "commission | discount | price_book | payout_policy | deal_policy | calendar | rounding | ..."
    text scope_level "program | track | tier | partner | deal"
    text scope_key "e.g. track=reseller, tier=select, org id"
  }
  RULE_VERSION {
    uuid id
    int version
    text status "draft | in_review | approved | rejected | withdrawn"
    tstzrange effective "half-open [from, to); upper bound null = open-ended"
    int schema_version "payload shape version"
    jsonb payload "validated by Zod per kind"
    uuid created_by
  }
  RULE_APPROVAL {
    uuid rule_version_id
    uuid approver_id "must differ from created_by"
    text decision
    text reason
  }
  CALCULATION {
    uuid id
    text lock_event "e.g. quote.approved, cash.collected"
    timestamptz locked_at
    jsonb inputs "amounts, tier, dates used"
    jsonb steps "operations in order, with rounding applied"
    bigint result_minor
    text currency
  }
  CALCULATION_RULE {
    uuid calculation_id
    uuid rule_version_id
    text role "price | discount | commission | rounding | ..."
  }
```

- **Submitted content never changes.** Once a version is submitted, its payload and effective start are fixed. To change a rate, create a new version. This mirrors how payment platforms treat prices: Stripe does not let you change a price's amount; you create a new price and archive the old one. ([Stripe: manage prices](https://docs.stripe.com/products-prices/manage-prices))
- **Supersession.** In one transaction, approve the successor, then close the predecessor's effective period at the successor's start, and audit both. The no-overlap constraint is checked at commit, so this order works even when the successor's start is set by the database. Superseded versions stay `approved` and remain available for historical lookup; only an un-started version can be `withdrawn`.
- **Withdrawal.** Withdrawing an approved successor that has not started, in one transaction, restores its predecessor's effective end to the next approved version's start (or open-ended if there is none), and audits the change. A test verifies there is never a gap in coverage for a rule set that had continuous coverage before.
- **No overlaps.** A half-open `tstzrange` exclusion constraint per rule set stops two approved versions from covering the same moment. ([PostgreSQL range constraints](https://www.postgresql.org/docs/17/rangetypes.html#RANGETYPES-CONSTRAINT))
- **No backdating.** The database records the approval time itself (`clock_timestamp()`, the real time, not the transaction's start), ignoring any value the caller sends. An approval cannot set an effective start earlier than that time; leaving the start empty means "effective immediately", from the approval time. Changing terms for the past is a separate correction (§7.5).
- **Future changes need no activation job.** Lookup uses the event's time, so a future-dated version applies automatically when its time comes.
- **Typed payloads.** `payload` is JSON for flexibility, but every kind has a Zod schema in `packages/contracts` with a `schema_version`. Invalid payloads are rejected at save time. Rates are stored in **basis points** (1% = 100 bps) and amounts in **integer minor units**, never floats.
- **Guardrails.** Finance-set bounds (for example, a maximum discount cap) are themselves a rule kind. Validation rejects a draft that exceeds them.

### 7.3 Lifecycle and approval

```mermaid
stateDiagram-v2
  [*] --> draft: admin creates or copies
  draft --> in_review: submit (payload validated, impact preview attached)
  in_review --> rejected: changes requested
  in_review --> approved: finance approver (≠ author) approves
  approved --> withdrawn: withdrawn before its effective start
  rejected --> [*]
  withdrawn --> [*]
```

Only a draft's content can change. "Changes requested" makes the version `rejected`, which is final; the author copies it into a new draft. So every payload an approver ever reviewed is kept exactly as they saw it. The database enforces these transitions.

An approved version is never deleted. When a successor starts, the predecessor's effective period is closed, and it stays approved for history.

- Program admins and finance users draft. A **different** Melp finance approver approves. The database rejects an approval by the author. Who may draft and approve each kind is **Open** (§17).
- Submitting a draft attaches an **impact preview**: the new version is run, read-only, against recent real events to show how earnings and prices would differ. Nothing is posted.
- Partners see only approved versions that apply to them, and only from their effective start. Drafts and "proposed" values never reach the partner portal.
- Every transition writes an audit event and an outbox event (used to refresh caches and notify affected partners).

### 7.4 Which rule applies

Each rule kind is resolved at its own **lock event** (§7.5). For that event, the resolver picks, per kind, the most specific approved version whose effective period contains the event time:

1. Deal-level exception (approved for that one deal)
2. Partner-level override (must cite the partner's signed agreement version)
3. Tier default for the track
4. Track default
5. Program default

If nothing matches, the calculation **fails loudly** and the event goes to a finance review queue. It never falls back to zero or to a hard-coded number.

### 7.5 Locking: what happens to past and in-flight deals

- One business result can use several rules: a quote uses a price book, a discount schedule and a rounding policy; an earning uses a commission schedule; eligibility uses the payout policy and calendar. **Each kind is resolved at its own lock event**, which is part of the rule data (for example, discount at quote approval, commission at cash collection). The lock points per track are a finance and legal decision (**Open**).
- A calculation stores **every** rule version it used (`calculation_rule`), its inputs, the operations in order with rounding, and the result. A quote also stores its locked terms. Later rule changes never alter any of these.
- To change terms for the past, finance runs an explicit **correction**: it is separately approved and audited, lists the affected calculations, and posts reversing entries plus new entries linked to both the old and new rule versions. History is never edited.

### 7.6 Performance and caching

Rule lookup is a small indexed query. Financial decisions (quotes, calculations, eligibility) **always read the database** inside their transaction; they do not use a cache. Display-only reads may cache a version's immutable parts (payload and effective start) by `rule_version_id`. Its status and effective end can change on supersession or withdrawal, so those cached fields are invalidated by the outbox event. "Which version is current" may be cached only until the next effective boundary.

## 8. Money and the ledger

- **Double-entry, append-only.** Every financial event is a journal entry with two or more postings that sum to zero per currency. Postings are never updated or deleted; mistakes are fixed with reversing entries.
- **Amounts** are signed `bigint` minor units plus an ISO 4217 currency code. Conversion between currencies follows a written FX policy (**Open**) and records the rate used.
- **Only the ledger service posts.** The internet-facing API's database login (`melp_app`) has no write access to ledger tables, so no bug or setting in the API can post money. Posting is done only by the worker's ledger service, under its own login (`melp_ledger`), from outbox events (§9). Each journal is idempotent by its unique source event. Partners read their own postings and journals through RLS.
- **Immutability in the database.** Posted journals and postings cannot be updated or deleted: no login has an `UPDATE` or `DELETE` grant on them, and a trigger rejects such changes even from the owner.
- **Partner-facing states** (accrued, eligible, held, paid) are **derived** from postings and eligibility decisions, not stored as an editable balance.
- **Eligibility** requires collected net cash, the refund hold from the active payout policy, and verified tax and bank details. All three come from records, not assumptions.
- **Database-enforced integrity.** A journal is posted atomically in one transaction. The database rejects a journal whose signed postings do not sum to zero per currency (a `DEFERRABLE INITIALLY DEFERRED` constraint trigger, fired for new journals and new postings, that checks each journal's per-currency sum and posting count at commit, so an empty journal also fails; a plain `CHECK` constraint cannot sum other rows. The trigger function is `SECURITY DEFINER` with `pg_temp` last on its search path and schema-qualified tables, so a caller's temporary table cannot stand in for the real one) ([PostgreSQL CREATE TRIGGER](https://www.postgresql.org/docs/17/sql-createtrigger.html)), rejects a posting whose currency or organization does not match its account, and allows only one journal per source event (unique key). Partner-facing ledger reads go through RLS. Tests cover concurrent and duplicate posting. ([Modern Treasury: ledger guarantees](https://docs.moderntreasury.com/ledgers/docs/ledgers-guarantees))
- **Payouts.** Each payout has a durable, unique **payout intent** per partner, currency, period and obligation, created before any money moves. Provider request and response IDs are stored on it, and an uncertain outcome (timeout, unknown status) is reconciled with the provider before any retry. The provider's idempotency key is an extra, short-term safeguard only: Stripe, for example, may prune keys after 24 hours. Phase 1 manual payouts use the same intent, approval and reconciliation records. ([Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests))

## 9. Background work and events

- **Transactional outbox** ([ADR 0006](adr/0006-transactional-outbox-and-worker.md)). A business change and its `outbox_event` row are written in the same transaction, through `OutboxWriter` inside `withTenant()`. A relay in the worker publishes them to BullMQ. This avoids the classic failure where the database commits but the message is lost, or the reverse.
- **At-least-once delivery.** Every job has an idempotency key (see the job tables in [PHASES.md](PHASES.md)) and must be safe to run twice. Database consumers get exactly one effect from the receipt table (`ReceiptConsumer`); a periodic repair scan recreates jobs lost from Redis, and permanent consumer failures are recorded durably and left for an operator.
- **Worker process.** `apps/api/src/worker.ts` runs the relay, repair and consumers as `melp_worker` (consumers under their own login, e.g. `melp_ledger`), with an internal health endpoint reporting liveness and progress (ADR 0006 and its step 4a-2 amendment).
- **Deadlines live in the database.** Deal response and protection deadlines are stored timestamps computed with the active business calendar, and a scheduled job re-checks them. The queue is never the only record of a deadline.

## 10. Data architecture

- **PostgreSQL is the source of truth.** Managed, highly available, with pgvector 0.8+ available for Phase 3.
- **Table ownership.** Each table belongs to one module. Another module reads it only through that module's exported service, or through a read-only view the owner publishes. Views over partner data must be created `WITH (security_invoker = true)` so the querying role's RLS applies, not the view owner's; they are granted only to intended roles and covered by cross-partner tests. ([PostgreSQL CREATE VIEW](https://www.postgresql.org/docs/17/sql-createview.html))
- **Identifiers.** UUIDs. PostgreSQL 17 (used locally) generates only UUIDv4 natively; `uuidv7()` arrives in PostgreSQL 18. If we choose v7, the application generates it, and migrations never call `uuidv7()` until production runs 18 or later. ([PG17 UUID functions](https://www.postgresql.org/docs/17/functions-uuid.html), [PG18](https://www.postgresql.org/docs/18/functions-uuid.html)) **Timestamps** are `timestamptz` stored in UTC; display converts to the user's locale and time zone.
- **Common columns** on mutable records: `organization_id` where partner-owned, `created_at`, `created_by`, `updated_at`, `updated_by`, and `version` for optimistic locking.
- **Migrations** follow expand and contract: add, deploy code that handles both shapes, backfill, and remove in a later release. ORM: Drizzle ([ADR 0005](adr/0005-orm-drizzle.md)).
- **Documents** carry owner, partner, visibility, version and deleted state from Phase 1, so Phase 3 AI search can enforce the same permissions.
- **Sensitive data** (tax and bank details) is stored encrypted, shown masked, and accessed only by designated roles, with every read audited.

## 11. Integrations

Each external service sits behind an **adapter** in the module that uses it, implementing an interface the module defines. Business code depends on the interface, so a provider can be swapped (for example Tipalti for Stripe Connect) by writing a new adapter.

**Webhooks:** the API's public HTTPS endpoint receives the call, verifies its signature, stores it as a `provider_event` row with a unique provider event ID, and acknowledges it. The worker then processes the stored event idempotently. ([Stripe webhooks](https://docs.stripe.com/webhooks))

## 12. Frontend architecture

- Next.js App Router. **Server Components** fetch data from the API on the server; client components are used only where interaction needs them.
- The frontends call the API only through a typed client generated from or built on `packages/contracts`. They never import from `packages/db`.
- UI permissions (hiding a button) are a convenience. The API still enforces every rule.
- `next-intl` provides 8 locales; `<html dir>` is set per locale; dates, numbers and currency go through shared formatters.
- `packages/ui` holds Melp brand tokens and approved components (Tailwind v4). Components enter it only after design sign-off.

## 13. Security

- Server-side authorization plus RLS on every request; cross-partner denial tests on every route.
- Secrets in a managed secret store (**Open**), never in the repository.
- Signed, short-lived URLs for files; uploads scanned before use.
- Rate limiting on authentication and public endpoints; API keys (Phase 2) stored hashed, scoped and rotatable.
- Dependency and container scanning in CI.
- OWASP ASVS as the verification checklist; OWASP Top 10 for LLM applications for the AI phase.

## 14. Observability

- **Errors:** Sentry. **Traces and metrics:** OpenTelemetry. **Product analytics and feature flags:** PostHog, with data minimization.
- Every log line and trace carries a request ID, and where allowed the organization ID. No tax, bank or personal data in logs.
- Feature flags control **releasing code**. They are never used to hold commercial values; those live in commercial rules (§7), which are approved and audited.

## 15. Deployment and environments

Development, test, staging and production. Staging mirrors production controls. Deploys follow the seven practices in the [tech stack review](TECH_STACK_AI_READINESS.txt): immutable builds, gradual health-checked rollout, graceful shutdown, expand-and-contract migrations, idempotent jobs, flags separate from deploys, and at least two replicas across availability zones. Hosting is **Open**.

## 16. AI readiness (Phase 3)

Every API action is a typed, permission-checked command, so the AI phase reuses those commands as its tools rather than adding new write paths. Search goes through one `search` module using pgvector inside PostgreSQL. Permissions are checked live before text enters the model, before a citation is shown, and before any action.

## 17. Open decisions

| Decision                                         | Owner                                | Blocks                   |
| ------------------------------------------------ | ------------------------------------ | ------------------------ |
| Hosting and regions                              | Operations owner with security owner | Phase 0 production       |
| Melp OIDC compatibility; enterprise SSO need     | Program admin with security owner    | Phase 0 sign-in          |
| Lock point per track for commission and discount | Finance approver with legal owner    | Phase 1 calculations     |
| Who may draft vs approve each rule kind          | Finance approver with program admin  | Phase 1 commercial rules |
| FX policy and supported payout currencies        | Finance approver                     | Phase 1 ledger           |
| Payout provider                                  | Finance approver                     | Phase 2 automation       |
| Secret storage and rotation                      | Operations owner with security owner | Phase 0 production       |

## 18. Glossary

- **Basis point (bp):** one hundredth of a percent. 25% = 2,500 bps.
- **Minor unit:** the smallest unit of a currency, such as cents. USD 100.00 = 10,000.
- **Effective dating:** storing when a record starts and stops applying, so the right version can be found for any date.
- **Lock point:** the business event at which a rate is fixed for a deal or transaction.
- **Outbox:** a table where events are written with the business change, then published by a worker.
- **RLS (row-level security):** PostgreSQL rules that filter which rows a database session can read or write.

## 19. How this was verified

Claude drafted this document and [CODE_STRUCTURE.md](CODE_STRUCTURE.md). Codex CLI reviewed both against current official documentation. Each side had to back every disagreement with a source. Both signed off after three rounds on 5 December 2026.

| Original draft                                              | Agreed change                                                                                                                                                      | Evidence                                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Rounding and payout cadence were fixed in code              | Both are admin-set policy data; calculation types stay in code                                                                                                     | [Stripe: manage prices](https://docs.stripe.com/products-prices/manage-prices)                                                    |
| Codex proposed admin-configurable precedence between scopes | **Rejected by Claude, accepted by Codex:** precedence stays fixed (most specific wins); stacking is explicit in the calculation type                               | Program rules in the phase-plan prompt need no reordering of scopes                                                               |
| Versions were "immutable", yet periods were open-ended      | Supersession closes the predecessor's period; withdrawal restores it; half-open `tstzrange` exclusion; no backdating, corrections are a separate approved workflow | [PostgreSQL range constraints](https://www.postgresql.org/docs/17/rangetypes.html#RANGETYPES-CONSTRAINT)                          |
| One `rule_version_id` per calculation                       | Every rule version used, the inputs and the ordered steps are stored                                                                                               | [Modern Treasury: ledger guarantees](https://docs.moderntreasury.com/ledgers/docs/ledgers-guarantees)                             |
| Cached "current version" invalidated only on approval       | Financial decisions always read the database; display caches expire at effective boundaries                                                                        | Follows from effective-dated lookup                                                                                               |
| Authorization before opening the RLS transaction            | Tenant context is set first, then the record is loaded and checked on the same connection                                                                          | [PostgreSQL SET](https://www.postgresql.org/docs/17/sql-set.html)                                                                 |
| Cross-module views were allowed                             | Views must use `security_invoker = true`                                                                                                                           | [PostgreSQL CREATE VIEW](https://www.postgresql.org/docs/17/sql-createview.html)                                                  |
| Ledger balance rule stated, not enforced                    | Deferred constraint trigger, no UPDATE or DELETE on postings, unique source event                                                                                  | [PostgreSQL CREATE TRIGGER](https://www.postgresql.org/docs/17/sql-createtrigger.html)                                            |
| Provider idempotency key prevents double payment            | Durable payout intent; provider keys are a short-term safeguard (Stripe may prune them after 24 hours)                                                             | [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests)                                                    |
| Module imports through `index.ts` barrels                   | NestJS exported providers and `*.public.ts`; no API barrels                                                                                                        | [NestJS: circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency)                                           |
| Worker handled provider webhooks                            | The API receives and verifies them; the worker processes stored events                                                                                             | [Stripe webhooks](https://docs.stripe.com/webhooks)                                                                               |
| "UUID v7 preferred"                                         | PostgreSQL 17 has no native `uuidv7()`; generate v7 in the app until production runs PostgreSQL 18                                                                 | [PG17](https://www.postgresql.org/docs/17/functions-uuid.html), [PG18](https://www.postgresql.org/docs/18/functions-uuid.html)    |
| Body parsing not considered                                 | Phase 0 task: route-specific parsing for Better Auth and raw webhook bodies                                                                                        | [Better Auth: NestJS](https://better-auth.com/docs/integrations/nestjs), [NestJS: raw body](https://docs.nestjs.com/faq/raw-body) |
