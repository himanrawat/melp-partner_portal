# Melp App Partner Portal — delivery phases

**Plan date:** 5 December 2026. This plan takes the existing repository from foundations through the agreed partner program, then adds automation and the later Build and AI capabilities. Later owner decisions are recorded in the Phase 0 scope amendment and ADRs below. **Sequencing amendment (2026-12-10):** Phase 1 is delivered UI first, one module per phase: Phase 1A (UI-1 … UI-11), then Phase 1B (B-1 … B-11) over the same 11 modules in the same order. The Launch gate now follows Phase 1B and precedes partner pilot access; see [Phase 1 sequencing](#phase-1-sequencing-ui-first-one-module-per-phase).

## Source conflicts and planning assumptions

- **Stack status:** [PRODUCT.md §Stack](PRODUCT.md#stack) calls the monorepo, API and PostgreSQL a proposal awaiting a decision. The explicit request for this plan and the later [tech stack review](TECH_STACK_AI_READINESS.txt) call for the Turborepo/pnpm, Next.js, NestJS and PostgreSQL structure already scaffolded here. This plan uses that structure as its working direction; the product owner must update `PRODUCT.md` or record a contrary decision at the Phase 0 review. Drizzle is chosen in [ADR 0005](adr/0005-orm-drizzle.md); hosting is still open.
- **Deal response:** [PRODUCT.md §Operating Context](PRODUCT.md#operating-context) says Melp *aims* to respond within 2 business days; this request says Melp *accepts or rejects* within that period. Plan a tracked 2-business-day service target, and have the channel owner approve its calendar, time zone, holiday policy and escalation before it becomes a published promise.
- **Exploratory mockup:** The [Home mockup](mockups/partner-home.html) shows an AI entry point in the shell and an individual tax form. AI is Phase 3, and partner companies generally use W-8BEN-E. The mockup supplies content and state ideas only; it does not approve a screen, contract term, metric or customer example.
- **Locale wording:** [PRODUCT.md §Accessibility & Inclusion](PRODUCT.md#accessibility--inclusion) says “the site already ships” in 8 locales. The portal now has translated message drafts and automated public-screen checks; native-language and full accessibility reviews remain release requirements.

- **Admin app:** Melp's admin app is an existing application outside this repository ([ADR 0007](adr/0007-admin-app-is-external.md)). This plan builds the API endpoints it needs, not its screens; admin screen rows were removed from the screen tables below. The existing admin app is also how Melp checks that the API and partner portal work.
- **Sequencing (owner decision, 2026-12-10):** The UI of every Phase 1 module is built first; backend and the rest of development start only when the UI track is complete. One phase covers exactly one module, so neither track has more phases than the 11 Phase 1 modules, and backend phases follow the same order. Phase 2 and Phase 3 modules receive their UI after their own gates. This replaces the earlier order in which the Launch gate preceded Phase 1 engineering; the Launch gate still precedes partner pilot access. Agreed by Claude and Codex CLI over four evidence-backed rounds.

**Scope rule:** Phase 1 is Refer, Deliver and pilot resellers. Distributor, service provider automation, technology alliance and Build capabilities stay in their stated later phases. All rates and discounts cited below are **proposed, pending finance**. Every commercial value in this plan (rates, discounts, prices, payout minimum and cadence, refund hold, deal response, protection and extension periods, attribution window, tier thresholds, MDF budgets) is **admin-configurable data**, not code: Melp admins draft it, a different finance approver approves it, and it takes effect as a dated, versioned rule ([ARCHITECTURE.md §7](ARCHITECTURE.md#7-commercial-rules-how-admins-change-commission-and-pricing)). Numbers written here are starting values for the first approved rule versions. Redington and Tata Tele are described only as *working with Melp*, subject to contract and operating-model checks. [Source: PRODUCT.md §§Operating Context, Capabilities and Constraints](PRODUCT.md#operating-context); [phase-plan request §Decisions already made](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them).

## Phase 0 — Foundations

**Scope amendment (2026-12-06; review order clarified 2026-12-07; approval gates updated 2026-12-08; accessibility acceptance updated 2026-12-10):** [ADR 0009](adr/0009-local-phase-0-before-uat.md) makes Phase 0 a **local development** milestone. UAT, staging, rollback and restore exercises, deployed admin-app checks and live hosting follow local development. [ADR 0008](adr/0008-phase-0-email-password-login.md) makes email and password the Phase 0 sign-in method and defers OAuth/OIDC, invitations, staff sign-in, account-approval enforcement and identity hardening. The owner accepted the recorded automated accessibility evidence for Phase 0 on 2026-12-10 and deferred real screen-reader listening and native-language wording review to later product review. This is a scope decision, not a claim that those reviews passed or that the application is certified WCAG 2.1 AA conformant. UI approval by product, channel and brand, and finance approval of the commercial-rules model and proposed rule kinds, are not Phase 0 exit requirements. The Launch gate still blocks a partner pilot until its required sign-offs are recorded. Where the original Phase 0 prose below describes earlier reviews or deferred work as immediate, these decisions take precedence. The local exit checklist below is authoritative for this milestone.

### Goal

Create the local foundation and a usable partner application, with recorded accessibility checks accepted for this milestone.

### In scope / Out of scope

**In:** repository and CI/CD; development and test environments; Drizzle/Prisma 8 spike; email/password sign-in under ADR 0008; organization roles and PostgreSQL row-level security; audit log; usable key-screen designs based on the approved Corbel template; OpenAPI/Zod contracts; the commercial-rules data model and approval design (rule sets, effective-dated versions, maker-checker approval, calculation records), with no rule values entered; observability; 8-locale and Arabic right-to-left scaffolding; local accessibility checks and automated application review. **Out:** live partner deals, onboarding, earnings, payouts, AI, distributor access and provider-specific integrations. The existing scaffold does not count as a completed foundation. [Sources: phase-plan request §Phase 0](prompts/phase-plan.prompt.md#3-write-docsphasesmd-with-this-structure); [tech stack review §§Architecture, Zero-downtime deploys](TECH_STACK_AI_READINESS.txt); [PRODUCT.md §Brand Commitments](PRODUCT.md#brand-commitments).]

### User stories

| Role | Story | Acceptance criteria |
| --- | --- | --- |
| Partner admin | As a partner admin, I can review the working sign-in and role-aware shell, so that I know where my team's work will live. | Review the implemented account context, denied access and session expiry after the application is usable; invitations remain deferred by ADR 0008. |
| Partner sales | As a partner sales rep, I can review proposed Home and deal states, so that status and next actions are understandable. | Prototype shows new, active, waiting and error states without real customer data. |
| Partner finance | As a partner finance user, I can review an earnings and verification prototype, so that amounts and holds are clear. | Design distinguishes accrued, eligible, held and paid; no unapproved rate appears as a published term. |
| Partner marketing | As a partner marketing user, I can review a brand-request prototype, so that the approval path is clear. | Preview includes submitted, changes requested, approved and revoked states. |
| Melp channel manager | As a Melp channel manager, I can review the proposed review-queue API response contract with the existing admin app team, so that I can plan review work. | The proposed response schema identifies owner, deadline and audit trail. |
| Melp finance approver | As a Melp finance approver, I can review ledger, payout and commercial-rule controls, so that financial decisions and rate changes are traceable. | Architecture review specifies integer minor units, basis-point rates, append-only entries, versioned and effective-dated rules, approval separation, no backdating and reconciliation. |
| Melp brand approver | As a Melp brand approver, I can review brand tokens and request states, so that later screens follow the guidelines. | Design review checks supplied logo use, contrast and approval/revocation rules. |
| Melp program admin | As a Melp program admin, I can assign organization roles and inspect audit events in a test environment, so that access changes can be verified. | Cross-partner access is denied in API and RLS tests; actor, scope and timestamp are recorded. |

### Screens

These are **design and technical prototypes**, not approved feature screens. Every row needs responsive and keyboard states for the application accessibility review. [Sources: PRODUCT.md §§Brand Commitments, Product Principles](PRODUCT.md#brand-commitments); [brand guidelines, logo and governance](melp-brand_guidelines/index.html#logo).]

| Prototype | Empty | Error | Loading |
| --- | --- | --- | --- |
| Sign-in and invitation | No invitation explains how to request access. | Invalid invite or identity mismatch offers a safe recovery path. | Provider handoff and return show progress. |
| Role-aware shell and account picker | No assigned workspace explains who can grant access. | Forbidden organization returns a clear denial. | Account and role resolution has a visible placeholder. |
| Home, deal and earnings key-screen concepts | New partner gets a next step rather than zero metrics. | Data failure does not imply zero deals or money. | Each widget has its own progress state. |
| Brand request concept | No submissions explains how to start. | Upload or decision failure retains the draft. | Submission and review show progress. |

### Data model

Define `organization`, `organization_membership`, `user`, `role`, `permission_grant`, `identity_link`, `invite`, `audit_event` and `document_access_metadata` (owner, partner, visibility, version, deleted state). Use UUID identifiers, actor and organization scope on every mutable record. Write tenant policies and a non-owner application database role in the ORM spike; choose the ORM only after comparing RLS, expand-and-contract migration SQL, filtered vector query and team workflow. Design `rule_set`, `rule_version` (status, half-open `tstzrange` effective period, schema version, typed payload), `rule_approval`, `calculation` and `calculation_rule`; the ORM spike also proves a `tstzrange` exclusion constraint and a deferred constraint trigger. No business ledger or rule table is populated yet. [Source: tech stack review §§ORM spike, AI readiness](TECH_STACK_AI_READINESS.txt).]

### API

Every command and query is typed in `packages/contracts`, authenticated, authorized server-side and audited when it changes access. [Source: tech stack review §§Architecture, AI readiness](TECH_STACK_AI_READINESS.txt).]

| Command or query | Permission rule |
| --- | --- |
| `POST /identity/session`, `POST /identity/invite/accept` | Provider identity must match a valid invite or existing membership; no arbitrary organization selection. |
| `GET /me`, `GET /me/organizations` | Authenticated user sees only active memberships. |
| `GET /organizations/:id/members`, `POST /organizations/:id/invites`, `PATCH /memberships/:id/role` | Partner admin can manage only its own organization and cannot grant Melp roles; Melp program admin uses a separately audited route. |
| `GET /audit-events` | Melp program admin or a partner admin for its own scoped events; sensitive payloads are redacted. |

### Background jobs

| Job | Trigger | Idempotency key |
| --- | --- | --- |
| Invite delivery | Committed invitation event | `invite:{inviteId}:version:{version}` |
| Audit retention/export probe | Scheduled compliance check | `audit-probe:{period}` |
| Restore drill reminder | Scheduled operations calendar | `restore-drill:{period}` |

Jobs use BullMQ/Redis only for delivery; the database stores durable state. A worker may retry without duplicating an invite or audit record. [Source: tech stack review §§Data and services, Zero-downtime deploys](TECH_STACK_AI_READINESS.txt).]

### Integrations

Connect Better Auth to Google and Microsoft only after identity and consent configuration is reviewed. Determine Melp OIDC compatibility; add WorkOS only if enterprise SSO is required. Select managed PostgreSQL with a pgvector 0.8+ upgrade path, highly available Redis and a hosting region after compliance review. Set up Sentry, OpenTelemetry and PostHog flags with data minimization. Do not connect payout, e-signature or email providers before their owners choose them. [Source: tech stack review §§Data and services, Operations and open questions](TECH_STACK_AI_READINESS.txt).]

### Non-functional requirements

All requests use server-side authorization plus RLS under the real non-owner app role. CI checks schema changes, security tests and build artifacts; staging mirrors production controls. Design meets WCAG 2.1 AA, keyboard and screen-reader use, Inter and approved Melp tokens, with `dir` set explicitly for Arabic and locale-aware dates and numbers in EN, AR, DE, ES, FR, HI, PT and VI. Set performance budgets after measuring a baseline. Deploy immutable versions with health checks, graceful shutdown, compatible database changes, at least 2 replicas across availability zones, rollback flags, Multi-AZ Postgres, available Redis and a tested restore path. [Sources: PRODUCT.md §§Brand Commitments, Accessibility & Inclusion](PRODUCT.md#brand-commitments); [tech stack review §Zero-downtime deploys](TECH_STACK_AI_READINESS.txt).]

### Testing

Unit-test permission decisions, locale and currency formatting and idempotency helpers. Integrate against PostgreSQL as the real app role to prove partner A cannot read or mutate partner B, including guessed IDs and admin acting on behalf; test the selected ORM's migrations and rollback compatibility. Use Playwright for sign-in, invite, keyboard navigation, Arabic layout and visible empty/error/loading states. Run a restore drill and a staged rolling-deploy/rollback exercise. [Source: tech stack review §§ORM spike, Operations and open questions](TECH_STACK_AI_READINESS.txt).]

### Metrics

Track build and deployment success, failed restores, access-denial test coverage, authentication failures, accessibility findings and page response baselines. Review actual observations before setting targets; no success threshold is assumed.

### Risks and mitigations

The unresolved identity path may block sign-in: ADR 0008 defers Melp OIDC beyond this local milestone. Database owner access may bypass RLS: use a separate application role and automated isolation tests. Visual rework may waste implementation effort: review the usable Corbel-based application with product, channel and brand before the partner pilot. Unknown regions or restore targets may block launch: assign owners before deployment.

### Dependencies

Product owner confirmation of stack status; identity-provider access; Melp brand files (the approved logo files are absent); security and data-residency requirements; and a representative partner/role matrix.

### Exit checklist

The owner accepted the recorded local development and accessibility evidence for Phase 0 on 2026-12-10. Manual assistive-technology and native-language review remains a later follow-up.

**Local development and automated checks**

- [x] Product owner records the architecture decision and ORM spike result, including reviewed SQL. *(Approved 2026-12-06: the product owner approved the architecture in the project status discussion; Drizzle was chosen after both ORM spikes and SQL review ([ADR 0005](adr/0005-orm-drizzle.md)).)*
- [x] Local and CI checks cover the API, portal, database migrations, worker health, observability hooks and feature flags; failure paths are documented. *(Completed locally 2026-12-08: full check, contract check, 89 database integration tests and 77 API/worker integration tests passed under Node 22. Internal worker metrics, a portal Team preview flag and failure-path instructions are recorded in [Phase 0 local verification](phase-0-verification.md). CI is configured to run these checks on the next push or pull request; the current edits are uncommitted.)*
- [x] Email/password sign-in, organization roles, an append-only audit model and RLS pass local tenant-isolation tests under [ADR 0008](adr/0008-phase-0-email-password-login.md). *(Completed 2026-12-06: identity, membership, audit table, scoped `GET /audit-events`, permission grants and local API/RLS denial tests pass. Audit writes for later access-changing commands remain with those commands; identity audit events are deferred by ADR 0008.)*
- [x] The project-owned Phase 0 HTTP operations and errors have a generated, versioned OpenAPI contract with a CI drift check and local contract tests. *(Completed 2026-12-06: generated from Zod in `packages/contracts/openapi/openapi.json`, served at `/openapi.json`, checked in CI and in local HTTP tests. Better Auth owns `/api/auth/*`; its vendor contract is outside this generated document.)*
- [x] Translations for the seven non-English locales and repeatable accessibility checks are ready for review. *(Completed locally 2026-12-08: all seven catalogs translated; key, interpolation and plural checks pass; repeatable axe, direction, overflow and keyboard checks pass on 32 sign-in/sign-up page and viewport combinations. See [localization and accessibility evidence](phase-0-accessibility.md). Native-language review remains a later follow-up.)*

**Accessibility evidence accepted for Phase 0**

- [x] The eight-locale application has recorded keyboard, accessibility-tree and automated WCAG 2.1 A/AA checks, including Arabic layout, accepted by the owner for Phase 0. *(Accepted by owner direction 2026-12-10: 176 authenticated page/state/viewport combinations passed axe, language, direction, overflow, landmark and accessibility-tree checks; focused keyboard/error and 320px reflow checks passed. A Home tile contrast issue was fixed. Real VoiceOver/NVDA listening and native-language wording review were not performed and remain deferred; see [accessibility evidence](phase-0-accessibility.md).)*

### After local development: UAT, staging and live validation

These are **later release checks**, not Phase 0 exit boxes. UAT checks the partner portal against the external admin app and the published API contract, including permission-denied and error responses. Staging checks Melp staff authentication, staff endpoints, deployed-origin CORS where needed, observability, feature flags, rollback and a restore drill. Live deployment follows successful UAT and staging review, with approved hosting, data region and operational owners. No local test counts as evidence for those environments.

## Phase 1 — MVP

### Goal

Let Refer, Deliver and pilot reseller partners onboard, register work, see status and earnings, and collaborate on accepted joint deals with Melp App.

### In scope / Out of scope

**In:** role-aware Home; the existing 4-step application, approval, e-signature, tax/bank verification and training; deals and referrals with manual CRM conflict checks; read-only Customers for pilots; manual finance-approved Quotes & Orders; append-only Earnings ledger; Enablement and certification; Marketing kit and brand requests; Affiliate links; Support; Team & settings; API endpoints the existing Melp admin app (a separate project, [ADR 0007](adr/0007-admin-app-is-external.md)) uses for these records; and **commercial-rules management** through those endpoints (draft, impact preview, approval by a second person, effective dating, withdrawal and audited corrections). Redington and Tata Tele, working with Melp, receive manual accounts only after contracts and operating models are checked. **Out:** distributor hierarchy, MSP provisioning, automated payouts/invoices, MDF, CRM sync, API keys/webhooks, technology alliances, marketplace and AI. Accepted reseller/services joint deals can open a Melp shared workspace; referrals receive status only, and affiliates receive neither workspace nor customer data. [Sources: PRODUCT.md §§Product Purpose, Capabilities and Constraints](PRODUCT.md#product-purpose); [phase-plan request §Phase 1](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them).]

### User stories

| Role | Story | Acceptance criteria | Module (phases) |
| --- | --- | --- | --- |
| Partner admin | As a partner admin, I can finish onboarding and invite my team, so that our organization can work under the right agreement. | Application, approval, signed agreement, verification and training have visible status; access starts only after the required gates. | 2 Apply and onboard; 3 Team (UI-2, UI-3; B-2, B-3) |
| Partner sales | As a partner sales rep, I can submit a pre-sale deal or referral and see who acts next, so that I do not need to email for status. | Manual CRM review records accept/reject and reason within the tracked business-day target; a protected deal starts its protection term on acceptance and permits the extensions allowed by the active deal policy (starting values: 90 days, one 30-day extension). | 4 Deals (UI-4; B-4) |
| Partner sales | As a pilot reseller rep, I can see read-only customers and request a manual quote, so that Melp can review a proposed order. | Customers are scoped to the pilot partner; only a finance-approved quote can become a manual order. | 5 Customers; 6 Quotes (UI-5, UI-6; B-5, B-6) |
| Partner finance | As a partner finance user, I can inspect accrued, eligible, held and paid entries, so that I can reconcile what is due. | Entries have source, currency, minor-unit amount, status and next eligibility reason; partner cannot edit ledger entries. | 7 Earnings (UI-7; B-7) |
| Partner marketing | As a partner marketing user, I can request use of a Melp asset, so that our materials are approved before publication. | Request records asset, intended use, approver, decision and revocation; the partnership lockup is limited to approved partnerships, and use of “Melp” in ads needs written approval. | 9 Marketing kit (UI-9; B-9) |
| Melp channel manager | As a Melp channel manager, I can review applications, registrations and workspace requests, so that I can resolve conflicts and deadlines. | Queue identifies owner, due time, decision reason and audit history; a partner cannot review its own submission. | 2 Onboarding; 4 Deals (B-2, B-4; admin-app API) |
| Melp finance approver | As a Melp finance approver, I can approve manual quotes and reconcile payout eligibility, so that money follows signed terms. | Amounts use integer minor units; approval is separate from submission; eligibility waits for collected net cash, refund window and verified tax/bank details. | 6 Quotes; 7 Earnings (B-6, B-7; admin-app API) |
| Melp brand approver | As a Melp brand approver, I can approve, request changes to or revoke a marketing request, so that partners use current assets. | Decision and notice are audited; partner use stops within 7 days of a stop request. | 9 Marketing kit (B-9; admin-app API) |
| Melp program admin | As a Melp program admin, I can configure approved tracks, roles and partner records, so that the pilot runs under signed schedules. | Changes are versioned and audited; draft economics are never exposed as published terms. | 2 Onboarding; 3 Team (B-2, B-3; admin-app API) |
| Melp program admin | As a Melp program admin, I can draft a new rate, price or policy version with an effective date and see its impact preview, so that finance can approve a change without engineering work. | Payload validates against its rule kind and finance guardrails; effective start cannot be in the past; impact preview posts nothing; partner override cites a signed agreement version. | Shared `commercial-rules` (built in B-4; extended in B-6, B-7, B-10) |
| Melp finance approver | As a Melp finance approver, I can approve, reject or withdraw a rule version drafted by someone else, and run an approved correction for past amounts, so that money always follows approved terms. | Author cannot approve; approving a successor closes its predecessor; withdrawal restores it; corrections post reversals and new entries linked to both versions; all transitions are audited. | Shared `commercial-rules` (built in B-4; extended in B-6, B-7, B-10) |

### Phase 1 sequencing: UI first, one module per phase

**Owner decision, 2026-12-10.** Phase 1 is delivered in two tracks over the same 11 modules, in the same order. **Phase 1A** builds the UI of every module (UI-1 … UI-11). **Phase 1B** starts only when Phase 1A is complete and builds each module's backend (B-1 … B-11), so B-*n* connects the finished UI of module *n* to live data. One phase covers exactly one module; neither track has more phases than modules. The [Launch gate](#launch-gate--before-the-phase-1-partner-pilot) follows Phase 1B and controls partner pilot access, not engineering. Phase 2 and Phase 3 modules receive their UI after their own gates. Agreed with Codex CLI over four evidence-backed rounds.

A **module** here is a partner-facing workspace: the ten Phase 1 workspaces in [PRODUCT.md §Capabilities and Constraints](PRODUCT.md#capabilities-and-constraints) plus **Apply and onboard** from the Screens table below. The API's shared modules (`commercial-rules`, `ledger`, `payouts`, `notifications`, `files`, `organizations`, `audit`; [ARCHITECTURE.md §4](ARCHITECTURE.md#4-inside-the-api-modules)) are not phases of their own: each is built in the first backend phase that needs it and extended by later ones, as the map shows.

#### Module map

| # | Module | UI phase | Backend phase | Screens row | API rows | Jobs | Rule kinds first used | Shared API modules | Cross-module completion |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Home and Action Center | UI-1 | B-1 | Home and Action Center | `GET /home`, `GET /actions` | — | — | `notifications` | B-1 wires account context and an empty Action Center; each later B-phase adds its own action sources. |
| 2 | Apply and onboard | UI-2 | B-2 | Apply and onboard | applications, agreements, verifications | E-signature notice; provider webhook reconciliation (first provider) | — | `onboarding`, `files`, `notifications` | Training gate is end to end only at **B-8**. |
| 3 | Team and settings | UI-3 | B-3 | Team & settings | `GET/PATCH /team` | Invite delivery (Phase 0 design, deferred by ADR 0008) | — | `organizations`, `identity`, `audit` | B-3 read path: `GET /team` serves active members of the session's active organization, with partner-admin `team.read` permission and an empty invitations list. Superseded on 2026-12-13 by [ADR 0012](adr/0012-members-join-requests-and-subdomains.md): join requests replace email invitations, admins add members with a temporary password and change basic roles; audit of team changes and email delivery remain. |
| 4 | Deals and referrals | UI-4 | B-4 | Deals & referrals list; Deal/referral detail and registration | deals, decisions, workspace, referrals | Deal response reminder; protection expiry; rule change notice | Deal policy, business calendar | `deals`, **`commercial-rules` (lifecycle built here)** | — |
| 5 | Customers (pilot, read-only) | UI-5 | B-5 | Customers, pilot read-only | `GET /customers` | — | — | `customers` | — |
| 6 | Quotes and orders | UI-6 | B-6 | Quotes & orders | quotes, approvals, orders | — | Price book, discount schedule, rounding, guardrails | `quotes-orders`, `commercial-rules` | — |
| 7 | Earnings | UI-7 | B-7 | Earnings | earnings, ledger, payouts, `GET /my-terms` | Earnings eligibility; payout preparation | Commission schedule, payout policy | `ledger`, `payouts`, `commercial-rules` | Affiliate earnings are end to end only at **B-10**. |
| 8 | Enablement and certification | UI-8 | B-8 | Enablement & certification | courses, completions, certifications | — | — | `enablement` | Completes the onboarding training gate from B-2. |
| 9 | Marketing kit and brand requests | UI-9 | B-9 | Marketing kit and brand requests | brand assets, requests, decisions | Brand notice; brand stop-use follow-up | — | `brand`, `files` | — |
| 10 | Affiliate links | UI-10 | B-10 | Affiliate links | `POST/GET /affiliate-links` | — | Attribution policy | `affiliates`, `ledger` | Completes affiliate attribution into Earnings from B-7. |
| 11 | Support | UI-11 | B-11 | Support | `POST/GET /support-cases` | Support notice | — | `support`, `notifications` | Closes Phase 1B. |

### Phase 1A — UI track (UI-1 … UI-11)

**Definition of done for every UI phase**

- Every state the Screens table names for the module (empty, error, loading and populated), role-aware navigation, and the owner, next action and timestamp where applicable.
- Built from Corbel components and Melp tokens ([components/TEMPLATES.md](../apps/portal/src/components/TEMPLATES.md), `shell.css`); one Melp Red primary action per view.
- Data comes from typed fixtures matching **draft** response schemas in `packages/contracts`, kept in a draft path that the OpenAPI generator does not publish. Fixtures use clearly fictional companies and no business numbers presented as real.
- Production shows only real account data or explained empty states. Populated sample views are reachable only through a development-only preview, the pattern Home uses (`home-dev-preview.tsx`, loaded only when `NODE_ENV` is not `production`). A presentation flag such as `TEAM_PREVIEW_ENABLED` is not a guard for fictional data: it defaults to true.
- A CI check asserts that the production build of the workspace routes contains no development preview or fixture data. (The development `/templates` routes import preview code by design and answer 404 in production; they are outside this check.)
- All 8 locales including Arabic right-to-left, keyboard use and automated axe, landmark and reflow checks pass for every state. Human screen-reader and native-language reviews are recorded separately; all of them are required by the Launch gate.
- Product and brand review of the module's screens is recorded, and Codex review passes.

**UI-1 — Home and Action Center.** Built on 2026-12-10: the real-account new-partner Home (setup checklist with the account's real review status, workspace card, role-aware section cards) and a development-only populated preview. Action Center built on 2026-12-10 against the draft `GET /actions` schema (`packages/contracts/src/draft`): needs you, waiting on Melp and recommended groups; role-specific ordering (`action-center/order.ts`, unit-tested); its own skeleton; a failure state that says actions are unavailable and shows the last refresh; and, in production, an explained empty state until backend B-1 supplies actions. The dev preview switches between real, sample, loading and error, and CI (`check:no-dev-fixtures`) fails if the fixture marker reaches the production build. The other Home cards render from the session's account record, loaded once by the shell, so they have no data source of their own to load or fail; summary cards that later modules add to Home take the same per-widget states. Accepted by the owner on 2026-12-12 (see *Owner review*, below).

**UI-2 — Apply and onboard.** The existing 4-step application, approval wait, agreement e-signature step, tax and bank verification with masked values, and the training-gate status. Failure keeps progress. Built on 2026-12-11 at `/onboarding` (partner admin and partner finance; `src/component/onboarding/`) against draft schemas in `packages/contracts/src/draft/onboarding.ts` (`GET /onboarding` plus save, submit, signing-session, tax and bank endpoints). A tracker shows the five gates (application, Melp review, agreement, tax and bank, training), each with its own card. The application is the melp.us form's four steps (Contact, Company, Partnership with the track picker, Review), with the same fields and option identifiers. Audience and promotion channel are asked of affiliates only, as on melp.us. Each step is validated with the contract's own field schemas; Continue saves progress, and a failed save, submission, signature start or verification keeps everything entered. Changes requested, approval wait (reviewer and expected date when known), rejection with reason, agreement ready, sent, signed and declined states are all covered. Tax and bank responses carry only masked values (`MaskedValueSchema` refuses more than four visible characters), and typed numbers are never stored in the browser. Training reads `unavailable` until B-8. Role rules: admins apply and sign, and finance may also send tax and bank details; other roles see who acts. In production the page shows an explained "not connected" state until B-2: the application can be prepared, every later gate says it is not connected, and sends fail and keep progress. The dev preview (`onboarding-dev-preview.tsx`) switches between every state, loading and unavailable, and can make every change fail; CI `check:no-dev-fixtures` covers it. Automated axe checks passed for all 12 states in English at 1280 px and Arabic at 390 px. Deviations from melp.us, to confirm at product review: phone is one international-format field instead of a country picker plus number; no captcha (the person is signed in); tax-form document upload waits for the `files` decision (B-2). Codex review on 2026-12-11 ended with no remaining findings after four rounds; the fixes were an HTTPS-only signing URL, strict tax and bank response objects, an E.164-style phone and HTTPS website check, affiliate-only fields enforced in the contract, serialized draft saves and tax and bank sends, and focus moved after a successful send. Accepted by the owner on 2026-12-12 (see *Owner review*, below). On 2026-12-12 onboarding moved out of its own page: it is now the **Partner setup** tab of Settings (`/settings?tab=setup`; `&step=<gate>` opens one gate; `/onboarding` redirects there), laid out like the Corbel template's settings with a progress card, a five-gate stepper and one gate shown at a time. Until every gate is done, Home shows the five gates with links into that tab. On 2026-12-13 ([ADR 0013](adr/0013-onboarding-after-approval-and-payout-details.md)) this changed again: the Partner setup tab is gone (`/onboarding` now redirects to Home). The application has two prefilled screens in the onboarding modal; after approval the same modal asks for the agreement (a checkbox acceptance; no e-signature provider) and payout details or "Add later". Training is no longer an onboarding gate. Company details and the agreement are in Settings › Workspace, and payout details are on Earnings.

**UI-3 — Team and settings.** Members and roles, invite, role change and the existing Settings page; a save failure restores the prior state; denied changes explain who can act. Built on 2026-12-11 at `/team` (partner admins; `src/component/team/`) against draft schemas in `packages/contracts/src/draft/team.ts` (`GET /team`, invite, cancel invitation, `PATCH /team/members/:id`; partner roles only, so a partner admin can never grant a Melp role). Members show name, email, role and join date; admins change roles in place, and the new role shows at once and reverts if the save fails. An invitation is listed as sending and removed again if it fails, keeping the typed email. Cancelling hides the invitation and brings it back on failure. A denial (403) says nothing changed and names the account's partner admins. A conflict (409, for example removing the last partner admin, a rule the API owns) and an outage are explained separately. Your own role cannot be changed here. A role guide lists what each role opens, read from `nav.ts` so the two cannot disagree. In production, until B-3, the list shows only the signed-in person from the account record and says the rest of the team appears once connected; invitations fail and restore the prior state. The dev preview (`team-dev-preview.tsx`) offers a fictional team, a team of one, loading and unavailable, with changes that save, fail, are denied or conflict. Settings links admins to Team. Automated axe checks passed for every Team state, a denied change and Settings, in English at 1280 px and Arabic at 390 px. Codex review on 2026-12-11 (UI-3 and the shared `SelectMenu` dropdown) ran seven rounds; the fixes were team changes sent one at a time with each pending change shown over the last confirmed team so a failure undoes only itself, per-item error messages, denied-change admin names taken from the confirmed team, success and cancellation announcements with focus kept or moved visibly, an invite form that never clears a newer draft, and a dropdown that follows the APG select-only combobox (active option as selected, cycling type-ahead by grapheme, PageUp/PageDown steps, keyboard choice kept on leaving, aria-required, visible focus when invalid, focusable while saving); the single low finding of round seven, focus moved before validation errors render, was fixed after it. Accepted by the owner on 2026-12-12 (see *Owner review*, below).

**UI-4 — Deals and referrals.** List with the Partner Center tab pattern (Inbound, Outbound, Favorites), registration form, detail with activity, protection countdown and the single permitted extension, conflict or permission reason, separate progress for submission, review and joint-workspace creation. Referrals show status only. Built on 2026-12-11 at `/deals` (partner admin and partner sales; `src/component/deals/`) against draft schemas in `packages/contracts/src/draft/deals.ts` (`GET /deals` with tab, status and search; `GET /deals/:id`; register; extension; favorite; joint workspace). Every commercial value (review target date, protection end, extension length, extensions allowed and used) and every permitted next step (`actions`) comes from the API; the portal only measures days to the API's end date. List, detail and registration are one page with the view in the URL (`?deal=…`, `?register=deal|referral`, via `history.pushState`), so records can be linked and Back works; focus moves to each view's heading. The list uses the Outbound, Inbound and Favorites tabs with counts, a status filter (the custom `SelectMenu`, owner decision 2026-12-11: no native `<select>`) and search; the list, its counts, total and refresh time come from one response, and a failed filter or search keeps the controls and the last results with the reason. With no records it explains registration and what the account's track may register (or why not); in production, until B-4, it explains registration and that eligibility is confirmed on approval. The detail shows submission, Melp review and joint-workspace creation as three separate steps (a referral has no workspace step and no protection), the conflict or rejection reason with Melp's note, the protection countdown with extensions used of allowed and the single request when the API permits it, details, and activity; with no activity it names the next permitted action. Favorites, extension, workspace and registration failures restore the previous state or keep what was typed and say why (denied, conflict, not found, session, unavailable). The shared Corbel `Segmented` control was fixed for right-to-left text (pill position and arrow keys). The dev preview covers the real account, a fictional pipeline, no records, a referral-track account, loading and unavailable, with request failure, denial and conflict. Verified: unit tests (model and registration fields, contracts), axe 0 violations across 26 states in en at 1280 px and ar at 390 px with no reflow overflow, production build clean of fixtures, boundaries clean. Codex review: 1 round, every finding fixed; no confirmation round, by owner decision (see *Owner review*, below).

**UI-5 — Customers.** Scoped read-only list and detail for pilot resellers; empty explains pilot scope; a denied or failed read shows no customer data. Built on 2026-12-11 at `/customers` (partner admin and partner sales in the navigation; `src/component/customers/`; no Home card, as the page is pilot-only) against draft schemas in `packages/contracts/src/draft/customers.ts` (`GET /customers` with status and search, `GET /customers/:id`; no write endpoints). Whether the account sees customers is the API's decision (`access`, with a reason: not in the pilot, track, role or onboarding), and the contract rejects a list that carries customers without the grant. Without access, or in production until B-5, the page explains what the reseller pilot covers and why nothing is shown; with access and none assigned, it explains how customers arrive. The list (status filter, search, total and refresh time from one response) opens a read-only detail in the URL (`?customer=…`): country, customer since, renewal, users, website, contact, partner rep, a link to the registered deal, and subscriptions. A denied or failed read, of the list or a detail, removes every customer from the screen and says why, keeping the filters (unlike Deals, which keeps the last results). Calendar days are formatted in UTC (`useDateFormat().calendarDay`, now shared with Deals). Verified: unit tests (model, contract), axe 0 violations across 22 states in en at 1280 px and ar at 390 px with no reflow overflow, production build clean of fixtures, boundaries clean. Codex review passed on 2026-12-12 after 10 rounds ("no remaining findings"). The rounds tightened: no customer data after a lost session, a denial, a list without the grant or a superseded answer that reports one (list and detail reads are generation-checked, and every successful list read re-reads the open customer); a `?customer=` link before B-5 shows the pilot explanation and reads nothing; focus on the loading and loaded detail heading and after a list retry (shared `component/layout/use-focus-recovery.ts`); keyboard-scrollable wide tables (`component/layout/scroll-region.tsx`); duplicate customer or subscription ids are refused by the contract.

**UI-6 — Quotes and orders.** Manual quote request, finance decision progress and manual order status; a failed approval or document keeps the request. Built on 2026-12-12 at `/quotes` ("Quotes & orders"; partner admin and partner sales in the navigation; no Home card, as quotes are pilot-only; `src/component/quotes/`) against draft schemas in `packages/contracts/src/draft/quotes.ts` (`GET /quotes` with status and search, `GET /quotes/:id`, `POST /quotes`, a reply when finance asks for changes, withdraw, and a request to make the quote document again). Quotes use the same pilot reseller grant as Customers (`access`), and whether this person may request now is the API's decision (`request`, with the price book's products and terms, the account's assigned customers and accepted deals, or a reason). The partner never types a price: a request names the customer (assigned, or a new company and country), one line per product with users and a term the product is sold on, an optional linked deal, a start date and a note; Melp finance prices it from the approved price book and discount schedule. The contract shows no price, discount or total before finance approves, then on every line in one currency; amounts are integer minor units as decimal strings (`MoneySchema`), formatted exactly in the reader's locale (`component/format/money.ts`, no floating point). The detail shows the request, finance decision, quote document and manual order as four separate steps; finance's reason when it asks for changes or declines; who acts next; a reply form when the API permits it; the priced lines once approved; a document download, or Try again when the document failed; the order state (pending, created with Melp's reference, or cancelled with a reason); a withdraw that asks once more in place; details and activity. A decision that could not be recorded, or a document that failed, keeps the request and says so. The list (status filter, search, total and refresh time from one response) keeps the last results on an outage and hides them on a lost session or access. In production, until B-6, the page explains the manual request path in four steps and that requests open once the account is connected and has an approved price book. The dev preview covers the real account, fictional pilot quotes in every decision, document and order state, a pilot with no quotes, a person who may not request, an account outside the pilot, loading and unavailable, with reads that fail and changes that fail, are denied or conflict. Verified: unit tests (contract, model, request fields, money and basis-point formatting), axe 0 violations across 11 states in en at 1280 px and 13 states in ar at 390 px (list states, every sample detail, the request form) with no reflow overflow, production build clean of fixtures, boundaries clean. Review rounds so far added: access-loss handling shared with Deals (a lost session or denial from any read or change hides the list, closes the request form with the reason and Try again, and keeps the draft; late, superseded or pre-loss answers are ignored); a denied or missing quote leaves the list until it is read again; a failed change marks the copy stale and reads it again; drafts kept while the form is away, cleared on Cancel or success; choices no longer offered are flagged and fixable; progress shows only real states (a rejection or changes requested stay on record, work under way continues after expiry, a document not started waits); the contract refuses prices, orders, validity dates or actions that contradict the status, unknown currency codes, duplicate ids and over-long text counted in user-perceived characters. Codex review: earlier rounds as above, then one round in this pass, every finding fixed; no confirmation round, by owner decision (see *Owner review*, below).

**UI-7 — Earnings.** Accrued, eligible, held and paid; ledger rows with source and next eligibility reason; payout status; *My terms* showing only approved, started versions. Totals and rows load separately, and a reconciliation failure never shows a false zero. Built on 2026-12-12 at `/earnings` (partner admin and partner finance in the navigation; `src/component/earnings/`) against draft schemas in `packages/contracts/src/draft/earnings.ts` (`GET /earnings`, `GET /ledger` with status and cursor, `GET /payouts`, `GET /my-terms`; no write endpoints). The page has four sections, each with its own read, skeleton, failure with Try again, and refresh time: totals, ledger, payouts and My terms. Totals show accrued, eligible, held and paid per currency (never added across currencies). While the ledger and payouts do not reconcile, the contract carries no totals at all, so the page says the totals can't be confirmed, with the last reconciliation, and shows no figure; nothing accrued yet explains when money accrues instead of a row of zeros. Ledger rows (newest first, a page at a time with Show more, a status filter on the custom `SelectMenu`) show source (linked to the deal when there is one), status, the next eligibility reason (waiting for the customer's payment, the refund window and its end, tax and bank verification, below the payout minimum, the payout day, a hold with its reason, or paid) and the exact amount. A correction is a separate negative entry naming the one it reverses; the contract refuses a negative amount without one, and a next step that contradicts the status. A failed first page or filter shows no rows; a failed further page keeps the rows already shown. Payouts show period, amount and state (preparing, scheduled, paid with reference, failed with why and that the money stays eligible), and the next run. My terms lists commission and payout-policy versions with rates, minimum, cadence and refund hold as the API sends them; the contract refuses a version that has not started or was approved after the response. A lost session or a denial from any read removes every section, says why and offers Try again, so no amount stays on screen. Amounts are formatted exactly from minor units (`component/format/money.ts`, now signed; the shared `Amount` moved to `component/format/amount.tsx`). In production, until B-7, the page explains how earnings move through the four states and that the account isn't connected to the ledger, with no figure. The dev preview (`earnings-dev-preview.tsx`) covers the real account, sample earnings, two currencies, nothing accrued yet, a failed reconciliation and loading, with every read failing, totals or the ledger failing alone, further rows failing, payouts denied and the session ending. Verified: unit tests (contract, model, signed money), axe 0 violations and no reflow overflow across 14 states in en at 1280 px and 14 in ar at 390 px (every preview state, Show more, a failed further page), the full eight-locale production scan of `/earnings` (admin and sales, 390 and 1280 px), production build clean of fixtures, OpenAPI document unchanged. Codex review: 5 rounds, every finding fixed; no confirmation round, by owner decision (see *Owner review*, below).

**UI-8 — Enablement and certification.** Assigned courses, progress and certificates; completion state survives a content failure. Built on 2026-12-12 at `/enablement` (every partner role in the navigation, as each member takes their own assigned training; `src/component/enablement/`) against draft schemas in `packages/contracts/src/draft/enablement.ts` (`GET /courses`, `GET /courses/:id` for a course's lessons, `POST /courses/:id/complete`, `GET /certifications`). Courses are grouped required first, then recommended, with required progress across them; each card shows status, lessons done of total, time, due or completion day and an action that fits its status. Completion lives in the course list, apart from the content: a course opened in the URL (`?course=…`, focus moved to its heading) keeps its status and progress on screen when its lessons can't be read, says the progress is saved and offers Try again. Lessons open in a new tab (HTTPS only in the contract). When every lesson is done the API allows Mark course complete; success updates the course and reads the certifications again, and a failure or conflict says why and that nothing changed. The contract refuses progress that contradicts the status and completion before every lesson is done. With no course, the API gives the next step (finish onboarding, which the partner admin does in the onboarding modal since ADR 0013; await approval; nothing assigned). Certifications are a separate read, so their failure leaves every course in place; each shows status, courses done toward it, earned and expiry days, and the certificate: a download, being prepared, or could not be made yet while the certification stands. In production, until B-8, the page explains what it will hold and shows no course. The dev preview (`enablement-dev-preview.tsx`) covers the real account, sample courses, every required course done, each no-course reason and loading, with courses, lessons or certifications failing, completion failing or conflicting, and the session ending. Verified: unit tests (contract, model, navigation), axe 0 violations and no reflow overflow across 17 states in en at 1280 px and 17 in ar at 390 px (list states, an open course, failed lessons, completion succeeding, failing and conflicting), completion outcomes checked in the browser, the full eight-locale production scan of `/enablement` at 390 and 1280 px, production build clean of fixtures, OpenAPI document unchanged. Codex review: passed on round 6 with no remaining findings (see *Codex review pass*, below). Accepted by the owner on 2026-12-12 (see *Owner review*, below).

**UI-9 — Marketing kit and brand requests.** Approved asset library, request with intended use, decision states including changes requested, approved and revoked, and the stop-use deadline. Built on 2026-12-12 at `/brand` (partner admin and partner marketing in the navigation; `src/component/brand/`) in the Corbel template's layout (figure tiles, `Segmented` tabs, an orders-style table and the side `Sheet` with a stepper) against draft schemas in `packages/contracts/src/draft/brand.ts` (`GET /brand-assets`, `GET /brand-requests`, `POST /brand-requests`; decisions and revocations stay in the admin app). Figures (approved assets, open requests, approved uses, stop-use notices) are counted from the reads and show a dash, never a zero, when a read fails. The Asset library tab shows each approved asset with kind, formats, update day, a signed HTTPS download (or why there is none: the partnership lockup before the partnership is approved, or a link Melp could not make) and Request use when the API allows it. The Requests tab lists the organization's requests, newest first, with use, status in words and the stop-use day for a revoked use; a request opens in a side sheet with its review steps, Melp's decision and note, the written approval reference, any stop-use notice with the deadline and days left, the intended use and the audited history. Changes requested lets the partner send a revised request that names the one it replaces. The request form (also a side sheet) takes asset, channel, intended use and an optional publication day, checks them with the contract's rules, notes that ads using the Melp name need written approval, and keeps what was typed when sending fails. The contract derives status from the decision and revocation, refuses a revocation of anything not approved, and limits only the partnership lockup to approved partnerships. With no asset, the API gives the next step (finish onboarding, await approval, none published) and the page explains the four-step request flow. Each read fails on its own with Try again (a lost session or denial reads as no access). In production, until B-9, the page explains what it will hold and shows no asset. The dev preview (`brand-dev-preview.tsx`) covers the real account, a sample kit with every status, no requests yet, the lockup limited, each no-asset reason and loading, with assets, requests or sending failing, a refused send and the session ending. The page and navigation label is Marketing kit. The Corbel `Sheet` gained a translatable close label, Tab containment, a keyboard-scrollable body, leaves Escape to an open menu, and no longer moves focus when a caller re-renders with a new `onClose`. Verified: unit tests (contract, model, form fields, fixtures against the contract), typecheck, lint, message parity in eight locales; axe 0 violations and no reflow overflow across 36 states and interactions in en at 1280 px and 36 in ar at 390 px on the dev server (every preview state and failure, each request sheet, Tab containment, Escape returning focus to the row, a revision and a new request sent and announced with focus on the list heading, an empty send focusing the first invalid field, Escape in a menu keeping the sheet open, failed and refused sends keeping what was typed, no console errors); the full eight-locale production scan of `/brand` at 390 and 1280 px; production build clean of fixtures. Codex review: 11 rounds, every finding fixed; no confirmation round, by owner decision (see *Owner review*, below).

**UI-10 — Affiliate links.** Eligibility explanation, link creation and copy, performance placeholders; an attribution or copy failure is visible. Built on 2026-12-12 at `/affiliates` (partner admin and partner marketing in the navigation, labelled Affiliate links; `src/component/affiliates/`) in the Corbel template's layout (figure tiles, an orders-style table and the side `Sheet`) against draft schemas in `packages/contracts/src/draft/affiliates.ts` (`GET /affiliate-links`, `POST /affiliate-links`). The read gives eligibility, whether this member may create a link, the Melp pages a link can open, the attribution policy in force and the links. Not eligible (finish onboarding, await approval, or the affiliate track isn't part of the partnership) explains why and how links work, with no link shown; the contract refuses links or creation for an ineligible organization. Figures (active links, clicks, sign-ups, conversions) are summed only over links that have figures and say how many those are; with none, a dash rather than a zero. The attribution window comes from the policy; with none in force the page says clicks are recorded but nothing is credited yet. Each link shows its name, destination, creation day, the HTTPS tracking link as selectable text with Copy link, status (active, or paused by Melp) and counts only, never who clicked; a link whose figures are not yet collected or could not be computed says so in words. Copying is announced; a refused copy says so and shows the link selected to copy by hand. Create a link (a side sheet) takes a name and a destination the API offers, checks them with the contract's rules, keeps what was typed when creation fails, and puts the new link first with focus on the list heading. In production, until B-10, the page explains how links work and shows none. The dev preview (`affiliates-dev-preview.tsx`) covers the real account, sample links with pending, ready and failed figures and a paused link, no links yet, no attribution policy, no permission to create, each ineligible reason and loading, with the read or creation failing or refused, the copy refused and the session ending. Verified: unit tests (contract, totals, form fields, fixtures against the contract, navigation), typecheck, lint, message parity in eight locales; axe 0 violations and no reflow overflow across 24 states and interactions in en at 1280 px and 24 in ar at 390 px on the dev server (every preview state and failure, copy reaching the clipboard and being announced, a refused copy, creation succeeding with focus on the list, an empty send focusing the first invalid field, failed and refused creation keeping what was typed, no console errors); the full eight-locale production scan of `/affiliates` at 390 and 1280 px; production build clean of fixtures. Codex review: passed on round 5, then rechecked after the shared Sheet focus change (round 6, one finding, fixed), every finding fixed; no confirmation round, by owner decision (see *Owner review*, below).

**UI-11 — Support.** Case history, new case with draft retention on failure, and a clear contact path. Built on 2026-12-12 at `/support` (every partner role; like Settings it is reached from the person menu, not the dock, which is already full for partner admins; `src/component/support/`) in the Corbel template's layout (figure tiles, an orders-style table and the side `Sheet` with a stepper) against draft schemas in `packages/contracts/src/draft/support.ts` (`GET /support-cases`, `POST /support-cases`). The read gives whether this member may open a case, the organization's cases (newest activity first) and Melp's contact path, which the contract makes required: a support email always, and support hours, a first-answer target and an HTTPS help centre when Melp publishes them. Figures count cases with Melp, waiting on the partner and resolved, plus the first-answer target (a dash when none is published). Each case shows subject, reference, topic, status in words and last update; it opens in a side sheet with three steps (received, Melp working or the partner's turn, resolved), what happens next (with the support email when Melp is waiting on the partner or to reopen a resolved case) and every message, oldest first. The contract requires a case to start with the partner's description and to wait on the partner only after Melp has answered. New case (a side sheet) takes subject, topic and description, checks them with the contract's rules and limits, and announces sending. The draft is kept when the sheet closes (the button becomes Continue your draft and the list says it is saved) and when sending fails or is refused, with the support email offered; only a sent case clears it, which then goes first with an announcement and focus on the list heading. With no case, the page explains how cases work next to the contact card; a member who can't open a case is told to ask their partner admin or email support. A failed read says to contact the Melp channel manager meanwhile. In production, until B-11, the page explains what it will hold and to contact the Melp channel manager, and shows no case. The dev preview (`support-dev-preview.tsx`) covers the real account, sample cases in each status, no cases yet, no permission to open a case, an email-only contact and loading, with the read or the send failing or refused and the session ending. Verified: unit tests (contract, totals, steps, form fields, fixtures against the contract, navigation), typecheck, lint, message parity in eight locales; axe 0 violations and no reflow overflow across 25 states and interactions in en at 1280 px and 25 in ar at 390 px on the dev server (reaching Support from the person menu, every preview state and failure, a case sheet with Escape returning focus to the row, an empty send focusing the first invalid field, a draft kept across closing and across failed and refused sends, a sent case announced, listed first and clearing the draft, no console errors); the full eight-locale production scan of `/support` at 390 and 1280 px; production build clean of fixtures. Codex review: 2 rounds, every finding fixed; no confirmation round, by owner decision (see *Owner review*, below).

**Shared shell fix — mobile dock (2026-12-12).** Below 1024 px the dock was a fixed row of 44 px buttons that never wrapped or scrolled, so a partner admin's nine pages (about 440 px) ran off both edges of a 390 px or 320 px screen. Being fixed, it never widened the document, so the reflow check could not see it. The bar now keeps a 12 px margin from the screen edges and scrolls sideways when the pages do not fit (WCAG 1.4.10), with 44 px buttons kept, no visible scrollbar, a fade on whichever edge hides buttons (in either direction), the current page scrolled into view when it changes, and a keyboard-focused button brought fully into view. The large-screen rail and its tooltips are unchanged (`src/components/shell/dock.tsx`, `shell.css`). `pnpm a11y:full` now checks the dock on every scanned page: on screen, buttons at least 44 px, the current page in view and, below 1024 px, the last button in view when focused; the check fails on the previous dock at 320 px. Verified: the full eight-locale scan (224 combinations plus the 320 px pages), and the dock measured on the dev server at 320, 390 (en and ar), 768 and 1280 px with axe 0 violations.

**Shared shell change — grouped navigation and centred states (owner direction, 2026-12-13).** Navigation follows the Corbel template: from 1024 px the primary tabs sit centred in the top bar (ink pill tabs); below it the bottom dock shows the same tabs. Grouped pages fold into one tab named after the group's first page the role sees, with the group's pages as glass sub-tabs beside the page title (`nav.ts` `navTabsFor`, `sectionTabs`): Deals with Customers and Quotes & orders; Marketing kit with Affiliate links. Team moved to the person menu. The shell now uses Corbel's own components (`components/corbel`: `TopBar`, `Dock`, `MoreSheet`, `PageHead`, `PillTabs`, `RiseTitle`), extended with link, label and slot props; the portal's copies were removed. As in Corbel, the dock is a tool rail at the start edge from 1024 px (Team, Settings, Support, notifications, theme) and a bottom bar below it (first two tabs, More sheet, notifications, theme); from 1024 px the frame is locked to the window and only the page scrolls. The frame is mounted by the `(shell)` layout so the tab pill travels between pages. A partner admin now has five tabs (Home, Deals, Earnings, Enablement, Marketing kit); `MAX_NAV_TABS` (7) is unit-tested for every role. `StatePanel` lost its side-by-side layout: every state is stacked and centred (docs/STATES.md). Earnings' empty state links to Settings › Payouts while payout details are missing, put off or rejected.

**Codex review pass (2026-12-12).** Each phase was reviewed by Codex (read-only, against this file, `AGENTS.md` and `docs/STATES.md`), round after round, fixing every finding until a round returned no findings or the review quota ran out (it did, on 2026-12-12). The owner then waived the remaining confirmation rounds. Results and fixes, by phase:
- *UI-8 Enablement* — clean on round 6. Lessons are read again whenever a course opens, and the page rereads courses, lessons and certifications quietly when it regains focus (a lesson tab returning); a failed quiet refresh keeps what is shown and adds a compact failed state with Try again. An ended session hides the whole page behind one noAccess state whose Try again rereads everything; a denial on one course's lessons or completion stays with that course. Replies are checked: superseded reads are dropped (but an access loss in any reply still counts), lessons for another course id are refused, and a completion reply must confirm the same course as completed, or the course is read again and the page says so. Completion state is kept per course, a second send while saving is ignored, and Mark complete is offered only for a course not already completed. A `?course=` link focuses the course heading. Every state uses `StatePanel`. The contract refuses an earned or expired certification with courses still to do, and each certification shows its course count. List reads treat a 404 as an outage.
- *UI-9 Marketing kit* — 11 rounds, every finding fixed. The contract now requires each request's history to be exactly submitted → decision → revocation, at those moments, compared as instants; requests newest first; notes and reasons with visible text; unique format labels. A revised request no longer counts as open. A send while the request list has failed reads the list again; a 409 keeps the form open with what was typed and reads the list again. On lost access the sheet and form empty at once and focus moves to the visible no-access heading. The stop-use countdown moves on at local midnight and is not computed on the server (`use-local-day.ts`, `useSyncExternalStore`); a phone shows the stop-use day in the request cell; the requests table is a keyboard-scrollable `ScrollRegion`. The asset figure counts every approved asset, captioned "In the library for partner use".
- *UI-7 Earnings* — 5 rounds, every finding fixed. A correction names the entry it reverses (reference, amount, posting day; contract `reversalOf` is now an object) and must be its exact negative in the same currency; every ledger entry has a short reference; a paid payout must carry Melp's reference; the 100% rate cap was removed from the contract (a cap belongs to the commercial rule). After lost access, Try again first rereads the refused section and shows the page again only if that read succeeds. Section failures and empty payouts and terms use `StatePanel`; a further ledger page announces how many rows were added and focus moves to the ledger heading when Show more disappears; the filtered no-results state has a description and is announced. A terms version's end is shown as the day before the next takes over. The accrual explanation now separates accrual (Melp records the sale) from the customer's payment and eligibility, in all eight locales.
- *UI-11 Support* — 2 rounds, every finding fixed. The contract requires cases newest activity first, messages oldest first, `updatedAt` no earlier than the latest message, and `waiting_on_partner` only while Melp's answer is the latest message; the subject and description limits document that the contract is their single source.
- *UI-10 Affiliate links* — clean on round 5; rechecked after the shared Sheet change (one finding, fixed below).
- *UI-6 Quotes* — one round in this pass: an account outside the pilot gets a noAccess state with its own heading; the failed detail and the unavailable request views use `StatePanel`.
- *UI-4 Deals* — one round: review requires a reason exactly for a rejection or conflict; the failed detail and denied registration use `StatePanel`. **Open product question:** Codex read "Referrals show status only" as hiding the customer, contact, notes and activity on a referral's detail. The contract reads it as no protection and no workspace step, with the partner still seeing what they registered. That reading was kept; product to confirm.
- *Shared* — the Corbel `Sheet` keeps Tab inside it until its exit animation ends, then moves focus to the opener, to a heading the view names (`component/layout/use-return-focus.ts`, used after a send in Brand, Affiliates and Support), or nowhere when another sheet took over (Revise). The API client sends `Accept-Language` from the page language (`requestHeaders`), so labels the API words follow the reader's locale. `lib/api/failure.ts` gained `accessLost`. The Sheet mirrors in right-to-left pages.
Verified after the last fixes: contract tests (138) and build, OpenAPI check, portal typecheck, lint, unit tests (178), production build with no development fixtures, and the full accessibility scan.

**Owner review (2026-12-12).** The owner reviewed UI-1 to UI-11 and accepted them for now, including the current reading of "Referrals show status only" (no protection or workspace step) and the accrual wording. The owner waived Codex confirmation rounds for the UI phases: the last fixes in UI-4, UI-6, UI-7, UI-9, UI-10 and UI-11 are accepted without another round, and the UI track is complete for now. The backend track (Phase 1B) is handed to Codex CLI, phase by phase from B-1.

### Phase 1B — Backend track (B-1 … B-11)

**Definition of done for every backend phase**

- The module's tables with organization scope, state, actor and timestamps; RLS policies and cross-partner denial tests under the real application role.
- Its API rows and background jobs (tables below), with server-side permission checks and audit on consequential actions.
- Each draft schema the module's UI uses is promoted to the published contract only after the real endpoint passes its empty, denied and error cases; the OpenAPI drift check covers it.
- The module's fixtures are replaced by live data, and the development preview keeps only what still helps review.
- The admin-app API endpoints for the module pass contract and permission tests locally. Checking them from the external admin app is a separate UAT step ([ADR 0007](adr/0007-admin-app-is-external.md)).
- Playwright covers the module end to end, including empty, error, loading, keyboard and Arabic states, and Codex review passes.

**B-1 — Home and Action Center.** `GET /home` and `GET /actions` with real account context and an empty Action Center; `notifications` holds Action Center items, and later phases add their sources.

  *Progress (2026-12-13).* `GET /actions` is built in the `notifications` API module (`apps/api/src/modules/notifications/`): any active member of the organization they act for gets an empty, contract-valid list with `refreshedAt`; no session is 401; no organization or a removed membership is 403. `ActionsResponse` is promoted from the draft to the published contract (`packages/contracts/src/actions.ts`, in OpenAPI); the draft path re-exports it. Home reads it on the server (`src/component/home/actions-source.ts`): items, an error state with Try again (a server refresh) on an outage, and the "not connected" state only for an API that does not serve the endpoint. Account context on Home already comes from `GET /me` and needs no new endpoint. **`GET /home` is deferred (owner decision, 2026-12-13):** every value in its draft (`draft/home.ts`: deal figures, earnings, tier progress) comes from B-4, B-7 and the tier rules, so a B-1 endpoint could only return invented zeros, which the UI rules forbid. Home keeps `summary: null` ("not connected") until those phases supply the figures. The integration test (`actions.integration.test.ts`) passes against the local database (3 tests). `pnpm a11y:full` (Playwright) covers Home with the Action Center read failing in all 8 locales, and checks its empty and error wording and keyboard Try again in English and Arabic; its mock `/me` now matches `MeResponseSchema`, so signed-in pages render instead of the outage screen.

**B-2 — Apply and onboard.** `partner_application`, `track_enrollment`, `agreement` (version and signature), `verification`; document metadata and signed access in `files`; account-approval enforcement deferred by ADR 0008; first e-signature provider and webhook reconciliation once the provider is chosen. The training gate reads completion from B-8.

**B-2 open decisions:** ADR 0013's accepted agreement and masked payout details supply the current live onboarding flow. E-signature and webhook need a provider; emails need a provider; tax forms and payout-country rules need product decisions; training completion needs B-8. Files and signed document access wait for the storage decision. These are not active gates in the ADR 0013 flow.

**B-3 — Team and settings.** Team listing, invitations and role changes deferred by ADR 0008, audited; a partner admin cannot grant Melp roles.

**B-4 — Deals and referrals.** `deal_registration` (replacing the Phase 0 test fixture), `deal_activity`, `deal_decision`, `deal_protection`, `referral`, `workspace_link`; one compensation owner per deal; manual CRM conflict review. **Commercial-rules lifecycle is built here**: rule-set and rule-version API for the external admin app, second-person approval, impact preview, effective dating, withdrawal and audited corrections, with deal policy and business calendar as the first rule kinds.

**B-5 — Customers.** `customer_visibility` scoped to the pilot reseller grant; read-only; affiliates cannot query customer data.

**B-6 — Quotes and orders.** `quote`, `manual_order`; finance approval separate from submission; price book, discount schedule, rounding and guardrail rule kinds.

**B-7 — Earnings.** Append-only postings on the Phase 0 ledger tables, calculation records storing every rule version used, eligibility (collected cash, refund hold, verified tax and bank details), manual payout preparation with minimum carry-forward, `GET /my-terms`; commission schedule and payout policy rule kinds.

**B-8 — Enablement and certification.** Courses, `training_completion` and certifications; completes the onboarding training gate.

**B-9 — Marketing kit and brand requests.** `brand_asset`, `brand_request` with written ad approval, decisions, revocation and the 7-day stop-use follow-up; signed asset access in `files`.

**B-10 — Affiliate links.** `affiliate_link` and attribution; attribution policy rule kind; attributed revenue reaches the ledger through the B-7 calculations.

**B-11 — Support.** `support_case` with separate audited Melp support scope; support notices.

### Screens

Every screen includes a role-aware navigation path and a visible owner, next action and timestamp where applicable. The Home mockup informs content and state coverage only. [Sources: PRODUCT.md §Product Principles](PRODUCT.md#product-principles); [Home mockup, data and new-partner states](mockups/partner-home.html); [Partner Center PDF pp. 7–8, workspaces](partner-center.pdf#page=7).]

| Screen | Phase | Empty | Error | Loading |
| --- | --- | --- | --- | --- |
| Home and Action Center | UI-1, B-1 | New partner sees setup actions; no zero-filled dashboard. | A failed widget says data is unavailable and shows its last refresh. | Independent cards and action list skeletons. |
| Apply and onboard | UI-2, B-2 | No application starts the existing 4-step form. | Save/e-sign/verification failure retains progress. | Each step and approval wait show progress. |
| Deals & referrals list | UI-4, B-4 | No records explains registration and track eligibility. | Failed filter/search preserves controls. | List, count and refresh time load together. |
| Deal/referral detail and registration | UI-4, B-4 | No activity prompts the next permitted action. | Conflict or permission failure shows reason. | Submission, review and workspace creation progress are distinct. |
| Customers, pilot read-only | UI-5, B-5 | No assigned customers explains pilot scope. | Denied or unavailable read shows no customer data. | Scoped list and detail placeholders. |
| Quotes & orders | UI-6, B-6 | No quote explains the manual request path. | Approval or document failure retains request. | Request and finance decision progress. |
| Earnings | UI-7, B-7 | No entries explains when money can accrue. | Reconciliation failure does not show a false zero. | Totals and ledger rows load separately. |
| Enablement & certification | UI-8, B-8 | No assigned course shows the required next step. | Course/certificate failure keeps completion state. | Content and progress placeholders. |
| Marketing kit and brand requests | UI-9, B-9 | No approved assets explains request flow. | Download/approval failure is explicit. | Assets and review status placeholders. |
| Affiliate links | UI-10, B-10 | No link explains eligibility and creation. | Attribution or copy failure is visible. | Link and performance data placeholders. |
| Support | UI-11, B-11 | No cases gives a clear contact path. | Failed submission retains draft. | Case history and creation progress. |
| Team & settings | UI-3, B-3 | No team members offers an invite action. | Invite/role save failure restores prior state. | Membership and account context placeholders. |

### Data model

Add `partner_application`, `track_enrollment`, `agreement` (version/signature), `verification`, `training_completion`, `deal_registration`, `deal_activity`, `deal_decision`, `deal_protection`, `referral`, `customer_visibility`, `quote`, `manual_order`, `workspace_link`, `brand_asset`, `brand_request`, `affiliate_link`, `support_case`, `notification` and `audit_event` references. Every record carries organization scope, state, actor and timestamps. Deal protection starts on acceptance; store deadlines as timestamps derived from the active deal policy and business-calendar rule versions, and record which versions were used. One compensation owner is enforced per deal. Brand requests store written ad approval and stop-request deadlines. Document metadata includes owner, partner, visibility, version and deletion state for later AI permissions. [Sources: PRODUCT.md §Operating Context](PRODUCT.md#operating-context); [brand guidelines, partnership lockup and termination](melp-brand_guidelines/index.html#partner); [tech stack review §§Money rules, AI readiness](TECH_STACK_AI_READINESS.txt).]

Use `ledger_entry` as append-only postings with source event, account, currency, signed integer minor units, posting time and reversal link; never edit a posted amount. Derive accrued, eligible, held and paid views from postings and eligibility decisions. Record collected cash, refund hold, tax/bank verification, payout batch and minimum-payout carry-forward in separate auditable records, with hold length, cadence and minimum taken from the active payout policy (starting values: 60-day hold, monthly, USD 100). Final rates are **proposed, pending finance**, never hard-coded from the planning proposal.

Build the Phase 0 commercial-rules tables: `rule_set`, `rule_version`, `rule_approval`, `calculation` and `calculation_rule`. Rule kinds in Phase 1: commission, discount, price book, payout policy, deal policy, business calendar, attribution, rounding and guardrails. Each kind resolves at its own lock event, with fixed precedence (deal exception, partner override, tier, track, program). Every calculation stores every rule version it used, its inputs and ordered steps. No match fails loudly into a finance review queue. [Source: ARCHITECTURE.md §7](ARCHITECTURE.md#7-commercial-rules-how-admins-change-commission-and-pricing). [Source: PRODUCT.md §§Operating Context, Capabilities and Constraints](PRODUCT.md#operating-context); [tech stack review §Money rules](TECH_STACK_AI_READINESS.txt).]

### API

All queries are tenant-scoped and all writes re-check permission in the API and database. Melp acting on behalf records both the Melp actor and target partner. [Source: tech stack review §Architecture](TECH_STACK_AI_READINESS.txt).]

| Command or query | Phase | Permission rule |
| --- | --- | --- |
| `POST/GET /applications`, `POST /applications/:id/submit`, `POST /applications/:id/decide` | B-2 | Applicant sees its draft; only Melp channel manager decides; signed schedules gate activation. |
| `POST /agreements/:id/sign`, `GET /verifications`, `POST /verifications` | B-2 | Partner admin signs or submits its own details; only designated Melp verifier marks verified; sensitive values are masked. |
| `GET /home`, `GET /actions` | B-1 | Authenticated member sees only actions for its memberships and role. |
| `POST/GET /deals`, `GET /deals/:id`, `POST /deals/:id/activity`, `POST /deals/:id/extension` | B-4 | Authorized partner sales/admin sees own deals; Melp channel reviews; no distributor exception in Phase 1. |
| `POST /deals/:id/decision`, `POST /deals/:id/workspace` | B-4 | Melp channel manager decides; workspace creation only for an accepted eligible joint deal and approved participants. |
| `POST/GET /referrals`, `GET /customers` | B-4 (referrals), B-5 (customers) | Referrals show status only; Customers requires pilot reseller grant and is read-only. Affiliates cannot query customer data. |
| `POST/GET /quotes`, `POST /quotes/:id/approve`, `POST/GET /orders` | B-6 | Partner sales requests; Melp finance approves; order creation needs approved quote and authorized Melp operator. |
| `GET /earnings`, `GET /ledger`, `GET /payouts` | B-7 | Partner finance/admin sees own ledger and payout status; Melp finance sees authorized reconciliation scope; no client ledger edits. |
| `GET/POST /rule-sets`, `POST /rule-versions`, `POST /rule-versions/:id/submit`, `GET /rule-versions/:id/preview` | B-4; rule kinds added in B-6, B-7, B-10 | Melp program admin or finance drafts; preview is read-only; partners have no access. |
| `POST /rule-versions/:id/approve`, `POST /rule-versions/:id/withdraw`, `POST /corrections` | B-4 | Melp finance approver only, never the author; withdrawal only before effective start; corrections need a second approver. |
| `GET /my-terms` | B-7 | Partner admin and finance see only approved versions that apply to their organization and have started. |
| `GET /courses`, `POST /courses/:id/complete`, `GET /certifications` | B-8 | Member sees assigned content and own completion; Melp program admin manages published material. |
| `GET /brand-assets`, `POST/GET /brand-requests`, `POST /brand-requests/:id/decision` | B-9 | Partner marketing sees approved assets and own requests; only Melp brand approver decides or revokes. |
| `POST/GET /affiliate-links`, `POST/GET /support-cases`, `GET/PATCH /team` | B-10, B-11, B-3 | Track eligibility and own-org roles apply; Melp support/program admins have separate audited scopes. |

### Background jobs

| Job | Phase | Trigger | Idempotency key |
| --- | --- | --- | --- |
| Deal response reminder/escalation | B-4 | Stored business-day due timestamp, rechecked by schedule | `deal:{id}:decision-due:{deadline}` |
| Protection expiry/extension notice | B-4 | Accepted protection timestamp and one approved extension | `deal:{id}:protection:{version}:{event}` |
| Earnings eligibility | B-7 | Collected cash plus the refund hold from the active payout policy and verified tax/bank state | `earning:{sourceEventId}:eligibility:{version}` |
| Payout preparation | B-7 | Due runs derived from the active payout policy's cadence and minimum carry-forward | `payout-batch:{period}:{partnerId}:{currency}` |
| Rule change notice and cache refresh | B-4, extended with each rule kind | Rule version approved, withdrawn or corrected | `rule-version:{id}:{transition}` |
| E-signature/brand/support notification | B-2, B-9, B-11 | Committed state change | `{eventType}:{recordId}:{version}` |
| Brand stop-use follow-up | B-9 | Brand revocation request and its 7-day deadline | `brand-stop:{requestId}:{version}` |
| Provider webhook reconciliation | First provider connection (B-2 e-signature); reused later | Verified provider event | `provider:{provider}:{eventId}` |

The ledger is the record of money; BullMQ delivers work at least once. Payout execution needs provider idempotency and a unique payout key even when it is still handled manually. [Source: tech stack review §§Data and services, Money rules](TECH_STACK_AI_READINESS.txt).]

### Integrations

Use CRM through a named human conflict-review process; no automatic sync yet. Choose e-signature after residency/retention review, email after deliverability and compliance review, and S3 with scoped signed access after document classification. Connect the Melp shared-workspace creation flow only after identity and participant permissions are defined. Select Tipalti or Stripe Connect only after finance confirms payout countries, tax treatment, currencies and operating flow; Phase 1 payout remains manual and finance-approved. Better Auth and observability continue from Phase 0. [Source: tech stack review §§Data and services, Operations and open questions](TECH_STACK_AI_READINESS.txt).]

### Non-functional requirements

RLS and API checks isolate partners; a distributor has no inherited visibility in this phase. Signed links expire and document access is audited. Every consequential action records actor, organization, decision and reason. WCAG 2.1 AA applies to all states and all 8 locales, with tested Arabic right-to-left layout. Set measured budgets for Home, deal lists, uploads and ledger queries, show per-widget freshness, and preserve backward-compatible API/schema behavior during immutable, health-checked deployments with rollback. Use approved Inter, colors, logo files and brand-request rules; never reproduce the exploratory mockup as an approved design. [Sources: PRODUCT.md §§Brand Commitments, Product Principles, Accessibility & Inclusion](PRODUCT.md#brand-commitments); [brand guidelines, logo and trademarks](melp-brand_guidelines/index.html#logo); [Partner Center PDF pp. 620–622, role-targeted actions](partner-center.pdf#page=620).]

### Testing

Unit-test deal calendars, protection boundaries, eligibility, integer-money arithmetic, every calculation type and every rounding mode. Test rule resolution precedence, effective-boundary lookups, no overlap, no backdating, supersession and withdrawal coverage, author-cannot-approve, missing-rule failure, that each calculation records its complete rule set, and that a correction reverses and reposts without editing history. Integration-test concurrent registrations, one compensation owner, manual decision audit, double-entry/reversal balance, webhook deduplication and cross-partner RLS for every API route, including customer and file access. Playwright covers application to training, deal acceptance/rejection, joint workspace access, finance approval, earnings states, brand revocation, empty/error/loading states, keyboard use and Arabic layout. Test a denied affiliate customer/workspace request and a denied partner A read of partner B's deal and ledger.

### Metrics

Record application completion, time to partner activation, deal submission and decision time, manual CRM conflicts, protected deal follow-through, support cases, training completion, brand-review time, ledger reconciliation exceptions and partner use of status pages. Collect one quarter of baseline metrics starting at pilot release, after the Launch gate; Gate 2 reviews it. Set targets only after that baseline. [Source: phase-plan request §Gate 2](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them).]

### Risks and mitigations

Unapproved price/rates or partner contracts could make offers invalid: block publication behind signed schedules and finance approval. An admin may enter a wrong rate or price: guardrail bounds, a second approver, impact preview, no backdating and audited corrections. Manual CRM checks may miss a duplicate: require a recorded reviewer and conflict evidence before acceptance. Financial retries may duplicate payouts: keep unique keys, ledger reconciliation and a second approver. Missing approved logo files block final visual sign-off: acquire them before release.

### Dependencies

**Engineering (Phase 1A and 1B):** approved visual direction and brand assets for each UI review; each provider and identity decision before the backend phase that needs it (e-signature and files storage by B-2, email by the first notice, payout provider choice before automated payouts in Phase 2). **Pilot access:** the Launch gate, which needs signed track schedules and the price book entered as approved rule versions; final finance policy, lock points per track, rule approval rights and FX policy; named CRM, billing, brand and access owners; and verified Redington and Tata Tele contracts before their manual accounts.

### Phase 1A exit — UI track complete (after UI-11)

- [ ] All 11 modules implement every state in the Screens table on Corbel components and Melp tokens, with product and brand review and Codex review recorded per module.
- [ ] Every API row a module reads has a draft response schema, kept outside the published OpenAPI document.
- [ ] CI asserts that the production build of the workspace routes contains no development preview or fixture data.
- [ ] Automated eight-locale, Arabic right-to-left, keyboard, axe, landmark and reflow checks pass for every module state; human screen-reader and native-language reviews done so far are recorded per module.

### Phase 1 exit — backend track complete (after B-11)

- [ ] All Phase 1 partner workspaces meet approved designs and accessibility review, and every admin API endpoint the existing admin app uses passes its contract and permission tests.
- [ ] Onboarding, manual deal review, joint workspace rules and manual finance approvals work end to end.
- [ ] Ledger and payout eligibility reconcile; retries do not create duplicate money movements.
- [ ] Finance has changed at least one rate and one policy in staging through the admin app (calling the API), with no deploy, and the change applied only to events after its effective start.
- [ ] Cross-partner, affiliate and role-denial tests pass at API, RLS and browser levels.
- [ ] Metrics instrumentation is live, so the one-quarter baseline that Gate 2 reviews can start at pilot release.
- [ ] Named-partner contracts are verified for the next gate.
- [ ] The existing admin app checks every API operation delivered in this phase against its published response contract, including permission-denied and error responses; representative partner-portal actions are checked against those API responses.

## Launch gate — before the Phase 1 partner pilot

The launch gate checks program authority as well as Phase 0 and Phase 1 acceptance **before partner access to the Phase 1 pilot**. It follows Phase 1B: the UI and backend tracks proceed before it, and nothing here blocks engineering. The proposed economics remain **proposed, pending finance** until approved schedules and the price book replace them. [Sources: phase-plan request §Phases already agreed](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them); [PRODUCT.md §Capabilities and Constraints](PRODUCT.md#capabilities-and-constraints).]

- [ ] Signed schedules exist for the Phase 1 tracks, with final terms and deal-protection rules. **Sign-off:** program admin and legal owner.
- [ ] Finance resolves the public pricing contradiction, and the first price book, commission and discount schedules, payout policy, deal policy, attribution policy and rounding policy exist as **approved rule versions** in production, each approved by someone other than its author. **Sign-off:** finance approver.
- [ ] Named owners are assigned for CRM conflict review, billing, brand approval and access review. **Sign-off:** program admin and channel manager.
- [ ] Phase 0 exit checklist is complete, including tenant-isolation evidence. **Sign-off:** product owner and security owner.
- [ ] The business calendar (time zone, holidays) and deal-response escalation exist as approved rule versions before any response promise is published. **Sign-off:** channel manager.
- [ ] Lock points per track, draft and approve rights per rule kind, and the FX policy are decided. **Sign-off:** finance approver and legal owner.
- [ ] Phase 1A and Phase 1B exit checklists are complete. **Sign-off:** product owner.
- [ ] For every Phase 1 module, a person has used the application with a real screen reader (VoiceOver or NVDA) and recorded the result, and native speakers have reviewed the wording in all seven non-English locales. Both were deferred from Phase 0. **Sign-off:** product owner.

## Gate 2 — before Phase 2

- [ ] A full quarter of baseline metrics has been reviewed; automation priorities are backed by observed work. **Sign-off:** product owner and channel manager.
- [ ] Redington and Tata Tele contracts and operating models are verified before any hierarchy or credit automation. **Sign-off:** program admin, legal owner and finance approver.
- [ ] Demand for each proposed automation is documented, with security and financial controls. **Sign-off:** product owner, channel manager and finance approver.
- [ ] Phase 1 tenant-isolation, reconciliation and restore evidence is current. **Sign-off:** security owner and operations owner.

## Phase 2 — Scale and automation

### Goal

Automate proven partner operations and extend the program to distributors, managed service providers and the technology alliance track.

### In scope / Out of scope

**In:** distributor hierarchy and explicitly assigned sub-reseller deal credit; provisioning and a multi-tenant MSP console for service providers; self-serve ordering, automated invoices and payouts; MDF requests and claims; CRM sync and automatic conflict detection; tier auto-evaluation; API keys and webhooks; technology alliance enrollment. **Out:** integration marketplace, public partner directory, self-serve developer sandbox, AI assistant and automatic access to unassigned sub-reseller records. Each workflow is enabled only after Gate 2 evidence and relevant contracts. [Source: phase-plan request §Phase 2](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them).]

### User stories

| Role | Story | Acceptance criteria |
| --- | --- | --- |
| Partner admin | As a distributor admin, I can view sub-reseller work assigned to my organization, so that I can manage agreed credit. | Assignment requires recorded sub-reseller consent; removal ends visibility immediately; access and credit are audited. |
| Partner sales | As a partner sales rep, I can place an approved self-serve order, so that I know its provisioned and invoice status. | Price book and agreement determine eligibility; duplicate submission creates one order. |
| Partner finance | As a partner finance user, I can download invoice and payout reconciliation records, so that I can match them to my ledger. | Each line traces to source order, cash event, currency and ledger posting; corrections use reversals. |
| Partner marketing | As a partner marketing user, I can submit an MDF request and claim, so that Melp can approve spend and evidence. | Approval precedes commitment; claim needs evidence and finance review; no budget is inferred. |
| Melp channel manager | As a Melp channel manager, I can review CRM conflict flags and tier changes, so that automated decisions remain explainable. | Conflicts include matched source and reviewer override; tier change has rule version and appeal path. |
| Melp finance approver | As a Melp finance approver, I can approve payout batches and reconcile provider results, so that retries cannot pay twice. | Unique payout key, provider idempotency, dual approval, webhook reconciliation and reversal path are demonstrated. |
| Melp brand approver | As a Melp brand approver, I can review MDF creative alongside brand requests, so that funded material follows approved terms. | Creative cannot move to claim approval without brand decision where required. |
| Melp program admin | As a Melp program admin, I can issue scoped API access and manage technology alliance eligibility, so that integrations stay within contract and role boundaries. | Key scopes, rotation, revocation, rate limits and audit log are enforced. |

### Screens

| Screen | Empty | Error | Loading |
| --- | --- | --- | --- |
| Distributor hierarchy and assignment | No sub-reseller explains consent and invitation. | Revoked/invalid consent hides data and explains next step. | Hierarchy and credit load by scope. |
| MSP tenant console and provisioning | No customer tenant offers an authorized start path. | Partial provision shows retry/support state without duplicate tenant. | Step-by-step provisioning progress. |
| Self-serve order and invoice | No eligible product explains contract/price-book gate. | Price change or duplicate request retains draft and clear reason. | Price validation, submit and invoice status separately. |
| Automated payouts and reconciliation | No eligible balance explains hold/carry-forward. | Provider failure shows held status, never paid. | Batch, transfer and reconciliation progress. |
| MDF requests and claims | No allocation explains program eligibility. | Missing evidence or denied claim retains submission. | Upload and decision progress. |
| CRM conflicts and tier review | No conflicts or changes states that explicitly. | Stale CRM sync blocks automatic acceptance. | Sync freshness and evaluation progress. |
| API keys and webhooks | No key or subscription offers scoped setup. | Delivery/revocation failure is visible. | Key creation and delivery history progress. |
| Technology alliance enrollment | No applications explains track rules. | Missing contract or security review blocks activation. | Review status and next owner shown. |

### Data model

Add `partner_relationship`, `assignment_consent` (grantor, grantee, scope, expiry, revocation), `credit_allocation`, `customer_tenant`, `provisioning_request`, price book rule versions for self-serve catalog prices (existing `commercial-rules`), `order`, `invoice`, `payout_batch`, `payout_attempt`, `provider_event`, `mdf_request`, `mdf_claim`, `crm_link`, `conflict_match`, tier policy rule versions, `tier_evaluation`, `api_key` (hash and scope), `webhook_subscription` and `webhook_delivery`. Distributor pool splits, service-provider wholesale margins and MDF budgets are new rule kinds in `commercial-rules`, not new tables of numbers. Preserve organization scope and immutable audit history. Monetary values remain integer minor units in append-only ledger postings; provider outcomes reconcile to postings, not to mutable balance fields. [Sources: phase-plan request §Phase 2](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them); [tech stack review §Money rules](TECH_STACK_AI_READINESS.txt).]

### API

| Command or query | Permission rule |
| --- | --- |
| `POST/DELETE /assignments`, `GET /hierarchy`, `GET /credit` | Sub-reseller admin grants/revokes explicit scope; distributor sees only active assigned records; Melp program admin reviews with audit. |
| `POST /provisioning`, `GET /tenants` | Authorized service-provider admin sees only customer tenants under its contract; Melp operator approves privileged transitions. |
| `POST/GET /orders`, `GET /invoices` | Eligible partner buyer orders under signed price book; partner finance sees own invoices; Melp finance can reconcile. |
| `GET /payout-batches`, `POST /payout-batches/:id/approve` | Melp finance approver with separation of duties; partner finance sees only its payout status. |
| `POST/GET /mdf-requests`, `POST/GET /mdf-claims`, `POST /mdf-claims/:id/decide` | Eligible partner marketing submits; Melp brand/finance approve their own stages; no self-approval. |
| `GET /crm-conflicts`, `POST /crm-conflicts/:id/resolve`, `POST /tiers/evaluate` | Melp channel manager resolves conflicts; program admin controls versioned rules; partner sees only its result and appeal path. |
| `POST/GET/DELETE /api-keys`, `POST/GET /webhooks` | Partner admin creates only contract-enabled scopes; secret is shown once; Melp security/program admin can revoke. |
| `POST/GET /alliance-applications` | Eligible technology alliance applicant sees own records; Melp program admin decides after required reviews. |

### Background jobs

| Job | Trigger | Idempotency key |
| --- | --- | --- |
| CRM sync and conflict scan | Provider change feed plus scheduled backfill | `crm:{source}:{recordId}:{version}` |
| Provisioning | Approved order/provisioning request | `provision:{requestId}:{stepVersion}` |
| Invoice issue | Fulfilled order and approved billing policy | `invoice:{orderId}:{priceVersion}` |
| Payout execution/reconciliation | Dual-approved batch; verified provider webhook | `payout:{batchId}:{partnerId}:{currency}` and `provider:{eventId}` |
| Tier evaluation | Review cycle or qualifying event | `tier:{partnerId}:{ruleVersion}:{period}` |
| Webhook delivery | Committed domain event | `delivery:{subscriptionId}:{eventId}` |
| Consent expiry/revocation cleanup | Consent timestamp or revocation event | `assignment:{id}:{version}` |

### Integrations

CRM sync requires an agreed field map, conflict authority and recovery procedure. Billing/provisioning needs contract and data-flow approval. Payout automation starts only after finance chooses Tipalti or Stripe Connect by country, tax and flow, then validates provider idempotency and reconciliation. API/webhook exposure needs security review, key storage/rotation and rate limits. Do not infer MDF budgets, provider countries or service-provider wholesale terms; all economic values remain **proposed, pending finance** until signed. [Sources: PRODUCT.md §Capabilities and Constraints](PRODUCT.md#capabilities-and-constraints); [tech stack review §§Data and services, Money rules](TECH_STACK_AI_READINESS.txt).]

### Non-functional requirements

Assignment consent narrows both API and RLS visibility and is revoked without stale cache access. Provisioning cannot cross tenants; financial jobs are safe on retry. Apply WCAG 2.1 AA and all 8 locales including Arabic right-to-left to new consoles and documents; measure and budget hierarchy, order, invoice and reconciliation response times from real usage. Versioned APIs and expand-and-contract migrations support health-checked rolling deployment, feature-flagged release and rollback. [Sources: PRODUCT.md §Accessibility & Inclusion](PRODUCT.md#accessibility--inclusion); [tech stack review §§Architecture, Zero-downtime deploys](TECH_STACK_AI_READINESS.txt).]

### Testing

Unit-test consent, tier rules, pricing versions, MDF gates and payout state transitions. Integrate CRM duplicates, webhook retries/out-of-order events, provider reconciliation, provisioning rollback, RLS for assigned and revoked sub-resellers, and simultaneous orders. Playwright checks distributor consent/revocation, MSP tenant switching, order-to-invoice, finance approval, MDF and key rotation in all required layouts. Verify that unassigned distributor and service-provider users cannot see another partner's records.

### Metrics

Compare manual effort, CRM conflict accuracy, order completion, provisioning failures, invoice correction, payout reconciliation exceptions, MDF decision time, API errors and tier appeals with Phase 1 baselines. Set targets after the baseline and contract reviews; do not assign invented thresholds.

### Risks and mitigations

Hierarchy may expose another partner's deals: enforce explicit, revocable consent in RLS and API tests. Automated money movement raises duplicate and tax risk: dual approval, ledger reconciliation and provider idempotency gate rollout. CRM data may be stale: show freshness and fall back to manual review. API keys widen exposure: scoped keys, rotation, expiry and audit.

### Dependencies

Gate 2 evidence; verified distributor and service-provider contracts; finance-approved rates/price book; CRM and billing owners; payout provider and country/tax decision; security review for API/webhooks; Phase 1 ledger and tenant controls.

### Exit checklist

- [ ] Distributor consent, revocation and credit are demonstrated with cross-partner denial tests.
- [ ] MSP provisioning and ordering recover safely from retries and partial failure.
- [ ] Automated invoices/payouts reconcile to append-only ledger entries and provider events.
- [ ] MDF, CRM, tiers and API/webhooks are enabled only for approved partners and contracts.
- [ ] Build-tier thresholds and API security review are ready for Gate 3.
- [ ] The existing admin app checks every API operation delivered in this phase against its published response contract, including permission-denied and error responses; representative partner-portal actions are checked against those API responses.

## Gate 3 — before Phase 3

- [ ] Build-tier thresholds are set from observed results and approved agreements; proposal economics remain labelled **proposed, pending finance** until final. **Sign-off:** program admin, channel manager and finance approver.
- [ ] An API security review process is running, with owners, entry criteria, threat model and evidence retention. **Sign-off:** security owner and program admin.
- [ ] Phase 2 consent, tenant, money and rollback controls pass review. **Sign-off:** security owner, finance approver and operations owner.

## Phase 3 — Ecosystem

### Goal

Give approved Build partners a governed way to publish integrations, develop safely, be discovered and co-sell with Melp.

### In scope / Out of scope

**In:** integration marketplace, self-serve developer portal and sandbox, partner directory, technology-partner co-sell and the separate AI phase below. **Out:** unreviewed public listings, production customer data in sandboxes and default cash for Build partners. Build economics are **proposed, pending finance**; co-sell compensation follows the signed schedule and one owner per deal. [Source: phase-plan request §§Program, Phase 3](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them).]

### User stories

| Role | Story | Acceptance criteria |
| --- | --- | --- |
| Partner admin | As a Build partner admin, I can manage our listing and developer access, so that approved staff maintain our integration. | Publication needs security, brand and program approval; removed staff lose access. |
| Partner sales | As a technology partner sales rep, I can submit a co-sell opportunity, so that Melp and our team know the next action. | Customer consent and one compensation owner are recorded; only accepted joint deals open a shared workspace. |
| Partner finance | As a partner finance user, I can see whether a co-sell deal has an approved financial schedule, so that I do not assume a default commission. | Unapproved economics display no payable amount; approved entries trace to signed terms. |
| Partner marketing | As a partner marketing user, I can request directory copy and assets, so that public claims are reviewed. | Listing stays draft until brand approval and can be revoked with an audit trail. |
| Melp channel manager | As a Melp channel manager, I can review co-sell ownership and follow-up, so that conflicts are resolved before acceptance. | Decision includes reason, owner and due action; cross-partner visibility is denied. |
| Melp finance approver | As a Melp finance approver, I can approve any exceptional co-sell economics, so that the ledger follows the signed schedule. | No default Build payout is created; approved postings use integer minor units and reversals. |
| Melp brand approver | As a Melp brand approver, I can approve or revoke directory and integration copy, so that partner claims remain current. | Publication workflow records version, approval and removal notice. |
| Melp program admin | As a Melp program admin, I can review integration security and partner-directory eligibility, so that only qualified partners publish. | API review evidence, Build thresholds and contract state are required. |

### Screens

| Screen | Empty | Error | Loading |
| --- | --- | --- | --- |
| Integration marketplace | No approved integrations explains submission path. | Unavailable listing is hidden or labelled withdrawn. | Catalog cards and filters load independently. |
| Developer portal | No app offers an approved create flow. | Invalid scope or expired key shows recovery. | Docs and app status placeholders. |
| Sandbox | No sandbox shows prerequisites. | Expired or failed environment shows reset path. | Provisioning status with owner and expiry. |
| Partner directory | No result explains filter scope. | Withdrawn listing cannot be opened. | Search and profile loading states. |
| Listing and integration review | No submissions states review criteria. | Rejected package preserves feedback and draft. | Scan, brand and program review progress. |
| Co-sell list and detail | No opportunities explains eligibility. | Conflict/consent denial hides customer details. | Status, next owner and workspace link progress. |

### Data model

Add `integration`, `integration_version`, `security_review`, `developer_app`, `sandbox_instance`, `listing`, `listing_approval`, `directory_profile`, `co_sell_opportunity`, `customer_consent` and `co_sell_owner`. Preserve document ownership, partner visibility, version and deleted state. A co-sell deal links to the existing ledger only when signed terms create a payable event; all money remains integer minor units and append-only. [Sources: phase-plan request §Phase 3](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them); [tech stack review §§Money rules, AI readiness](TECH_STACK_AI_READINESS.txt).]

### API

| Command or query | Permission rule |
| --- | --- |
| `POST/GET /developer-apps`, `POST /sandboxes`, `DELETE /sandboxes/:id` | Build partner admin/developer under active contract and approved API scopes; sandbox has no production customer access. |
| `POST/GET /integrations`, `POST /integrations/:id/submit`, `POST /integrations/:id/approve` | Partner author sees own drafts; Melp security/program reviewers approve separate stages; public sees only published versions. |
| `POST/GET /directory-profiles`, `POST /directory-profiles/:id/publish` | Partner admin edits own draft; Melp brand and program admins approve; public query returns approved profiles only. |
| `POST/GET /co-sell`, `POST /co-sell/:id/decide`, `POST /co-sell/:id/workspace` | Named partner/Melp participants with customer consent; only Melp channel decides; accepted joint deal only for shared workspace. |

### Background jobs

| Job | Trigger | Idempotency key |
| --- | --- | --- |
| Integration scan and review notice | New package version | `integration:{id}:version:{version}:scan` |
| Sandbox provision/expiry | Approved request and expiry timestamp | `sandbox:{id}:generation:{version}` |
| Listing publication/withdrawal | Final approval or revocation | `listing:{id}:version:{version}:publish-state` |
| Co-sell reminder | Agreed next-action timestamp | `co-sell:{id}:action:{version}` |

### Integrations

Marketplace publication needs a security review process, package scanning, support owner and takedown path. Sandbox resources need isolation, quotas and expiry policy. Directory publication needs brand approval and partner consent. Melp shared workspaces require participant mapping and revocation behavior. Any financial integration reuses the approved Phase 2 payout flow, never a new default Build payout.

### Non-functional requirements

Public catalog and directory data is separated from private partner records; sandbox access cannot reach production customer or ledger data. Apply WCAG 2.1 AA and 8-locale/right-to-left review to developer, directory and marketplace screens. Measure catalog search and sandbox startup before setting budgets. Versioned APIs, immutable artifacts, safe migrations, health checks and feature flags keep deployments compatible. [Sources: PRODUCT.md §§Brand Commitments, Accessibility & Inclusion](PRODUCT.md#brand-commitments); [tech stack review §Zero-downtime deploys](TECH_STACK_AI_READINESS.txt).]

### Testing

Unit-test eligibility, listing state and co-sell owner rules. Integration-test package review, sandbox isolation, access revocation, public/private directory boundaries and cross-partner co-sell denial. Playwright covers submit-to-publish, takedown, sandbox expiry, directory search, consent and accepted joint workspace in keyboard and Arabic layouts. Security review runs against API keys, package input and sandbox escapes.

### Metrics

Track approved and withdrawn integrations, developer onboarding, sandbox failures, directory engagement, co-sell review time, accepted opportunities and security findings. Set targets only after Phase 2 and early Phase 3 baselines; do not infer a payout target for Build partners.

### Risks and mitigations

Unsafe integration packages or sandboxes can expose data: scan, isolate, review and provide takedown. Directory claims can imply unapproved endorsement: brand approval and revocation. Co-sell can create ownership disputes: record consent, one compensation owner and a Melp decision before a workspace or ledger entry.

### Dependencies

Gate 3; Build-tier thresholds; API security review; signed technology-partner agreements; brand and legal publication rules; sandbox infrastructure and support owner; Phase 2 keys/webhooks and Phase 1 shared-workspace controls.

### Exit checklist

- [ ] Marketplace, developer portal, sandbox, directory and co-sell pass security, brand and accessibility review.
- [ ] Public listings require approval and can be withdrawn without stale public exposure.
- [ ] Sandbox and co-sell cross-partner/customer access tests pass.
- [ ] AI phase below is independently gated before any partner data reaches a model.
- [ ] The existing admin app checks every API operation delivered in this phase against its published response contract, including permission-denied and error responses; representative partner-portal actions are checked against those API responses.

### AI phase within Phase 3 — conditional workstream

#### Goal

Add permission-bound search and assisted actions over partner data only after the core access model and evaluation evidence support it.

#### In scope / Out of scope

**In:** pgvector 0.8+ inside the existing PostgreSQL, chunk/embedding tables, hybrid full-text/trigram/vector search, cited answers and typed actions with confirmation on consequential writes. **Out:** a dedicated vector database by default, cross-partner retrieval, model access to hidden documents and autonomous high-impact writes. A move to Milvus or another store requires measured quality, latency, cost or operational limits rather than a vector-count threshold. [Source: tech stack review §AI readiness](TECH_STACK_AI_READINESS.txt).]

#### User stories

| Role | Story | Acceptance criteria |
| --- | --- | --- |
| Partner admin | As a partner admin, I can ask about my organization's agreements and status, so that I can find an answer with a source. | Only live permitted passages appear; revoked document access removes later results. |
| Partner sales | As a partner sales rep, I can find my permitted deal guidance, so that I can act on the current rule. | Answer cites accessible versioned documents and never another partner's deal. |
| Partner finance | As a partner finance user, I can ask why an earning is held, so that I can inspect the underlying ledger status. | Response uses current authorized entries; no invented amount or eligibility date. |
| Partner marketing | As a partner marketing user, I can find approved brand assets, so that I use current copy. | Revoked asset is absent; citation rechecks live permission. |
| Melp channel manager | As a Melp channel manager, I can propose a typed follow-up action, so that routine work is faster. | Command arguments are validated; consequential write needs confirmation and an audit event. |
| Melp finance approver | As a Melp finance approver, I can inspect a suggested reconciliation step, so that I can decide safely. | Assistant cannot approve or release money without my live permission and explicit confirmation. |
| Melp brand approver | As a Melp brand approver, I can compare current approved copy with a request, so that I can review it faster. | Sources are versioned and scoped; model cannot publish an approval by itself. |
| Melp program admin | As a Melp program admin, I can review AI audit and grounding results, so that unsafe behavior is found before rollout. | Evaluation reports answer grounding, prompt injection and cross-partner leakage. |

#### Screens

| Screen | Empty | Error | Loading |
| --- | --- | --- | --- |
| Search and answer | No permitted result says so without revealing hidden titles. | Model/search failure offers ordinary navigation. | Retrieval and answer progress are distinct. |
| Citation preview | No current access hides passage and offers access request path. | Revoked/deleted document closes preview. | Live permission check shown before passage. |
| Action review and confirmation | No eligible command explains role limit. | Failed or denied command leaves source state unchanged. | Validation, confirmation and execution states are separate. |
| Melp evaluation/audit view | No evaluation run says deployment is blocked. | Incomplete run is labelled invalid. | Test and metric progress shown. |

#### Data model

Create `document_chunk`, `embedding` (model/version), `search_index_version`, `ai_query_audit`, `ai_citation_audit`, `ai_action_proposal` and `ai_evaluation_run`; each links to document owner, partner, visibility, version and deleted state from Phase 1. Do not duplicate access truth in the index. Existing money remains integer minor units and append-only; AI cannot mutate ledger entries directly. [Source: tech stack review §§AI readiness, Money rules](TECH_STACK_AI_READINESS.txt).]

#### API

| Command or query | Permission rule |
| --- | --- |
| `POST /ai/search`, `POST /ai/answers` | Authenticated user; each candidate is checked against live document permission before text enters model context, and citations are checked again before display. |
| `POST /ai/actions/propose`, `POST /ai/actions/:id/confirm` | Typed command from existing API contract; confirm uses the user's live scoped rights, validates arguments again and audits consequential writes. |
| `GET /ai/audit`, `POST /ai/evaluations` | Authorized Melp security/program admin only, with redaction of private content in reports. |

#### Background jobs

| Job | Trigger | Idempotency key |
| --- | --- | --- |
| Chunk/index update | Published document version | `document:{id}:version:{version}:embedding:{model}` |
| Deletion/revocation invalidation | Access or deletion event | `document:{id}:access-version:{version}:invalidate` |
| Grounding/leakage evaluation | Candidate release or periodic review | `ai-eval:{releaseId}:{datasetVersion}` |

#### Integrations

Choose model provider, region, retention and logging only after data-residency and privacy review. Confirm the managed PostgreSQL version supports pgvector 0.8+; create the extension only when this phase starts. Route search through one API module so a later store change does not alter callers. AI uses existing typed commands, audit and observability; no separate vector service is assumed. [Source: tech stack review §AI readiness](TECH_STACK_AI_READINESS.txt).]

#### Non-functional requirements

Live permission checks occur before model context, before citation display and immediately before actions. Deletion and revocation invalidate stale results. Prompt injection defenses treat retrieved documents as untrusted. WCAG 2.1 AA and all 8 locales, including Arabic right-to-left, apply to answer, citation and confirmation UI; evaluate language quality per locale. Benchmark partner-scoped relevance, latency, write load and index memory before setting targets. Use feature flags and rollback to withdraw AI without changing core workflows. [Source: tech stack review §The permission rule for AI](TECH_STACK_AI_READINESS.txt).]

#### Testing

Unit-test permission filtering, citation rechecks, typed argument validation and prompt-injection handling. Integration-test deleted/revoked documents, cross-partner retrieval, concurrent permission changes and action reauthorization. Playwright covers search, citations, denial, confirmation and failure recovery in all required layouts. Evaluate grounding and cross-partner leakage against the OWASP Top 10 for LLM applications before rollout. [Source: tech stack review §The permission rule for AI](TECH_STACK_AI_READINESS.txt).]

#### Metrics

Measure answer grounding, citation validity, permission denials, cross-partner leakage attempts, user corrections, action confirmation rate, latency, index size and cost on a representative approved dataset. Set go-live thresholds after the evaluation baseline and security review; no invented quality score or vector-count threshold is used.

#### Risks and mitigations

Stale permissions may leak data: re-check at retrieval, citation and action time, and invalidate on revocation. Retrieved text may carry hostile instructions: isolate it from command policy and test adversarial cases. AI may fabricate money or policy: cite current source records and require human confirmation on writes. Model cost may grow: benchmark with real partner-scoped queries before selecting infrastructure.

#### Dependencies

Phase 1 document metadata and audit, Phase 2 API controls, Gate 3 security review, approved data region and model contract, current permissions, representative evaluation data and measured search requirements.

#### Exit checklist

- [ ] Partner-scoped hybrid search passes quality, latency, load and memory benchmarks.
- [ ] Revocation/deletion and cross-partner leakage tests pass at retrieval, citation and action time.
- [ ] Consequential actions require live authorization, typed validation, explicit confirmation and audit.
- [ ] Security, privacy, accessibility and locale reviews approve a feature-flagged rollout and rollback.

## Relative timeline

These are **effort estimates, not launch dates**. Phase 1 is shown as one bar because no measured basis yet exists for splitting it into the UI and backend tracks. The diagram uses Unix time zero only as a plotting origin; `W` means elapsed week from kickoff, not a calendar week. Bars show the upper end of each estimated range and gates may move if evidence or contracts are missing. AI is a conditional Phase 3 workstream and can be delayed independently. Mermaid supports `w` durations, `after` dependencies and milestones. [Mermaid Gantt syntax](https://mermaid.js.org/syntax/gantt); [phase-plan request §Cross-phase sections](prompts/phase-plan.prompt.md#3-write-docsphasesmd-with-this-structure).

| Work | Effort or wait | Illustrative relative weeks at upper bound | Gate |
| --- | --- | --- | --- |
| Phase 0 | **Estimate: 4–6 weeks** | W1–W6 | Phase 1A starts; complete locally |
| Phase 1 (1A UI track, then 1B backend track) | **Estimate: 10–16 weeks in total**, the existing undivided estimate; the split between 1A and 1B waits for a task breakdown at the start of UI-1 | W7–W22 | Launch gate after Phase 1B; baseline observation starts at pilot release |
| Baseline observation | One quarter, required by Gate 2; not an effort estimate | W23–W35 in the illustration | Gate 2 after review and contracts |
| Phase 2 | **Estimate: 12–20 weeks** | W36–W55 | Gate 3 after security process and thresholds |
| Phase 3 core | **Estimate: 12–20 weeks** | W56–W75 | Ecosystem release review |
| AI phase within Phase 3 | **Estimate: 6–12 weeks**, conditional | W56–W67 if authorized at Gate 3 | Separate AI security and evaluation review |

```mermaid
gantt
    title Relative delivery weeks (upper estimate; zero is a plotting origin)
    dateFormat X
    axisFormat " "
    tickInterval 1w
    section Foundations
    Phase 0 estimate 4 to 6 weeks :p0, 0, 6w
    section MVP
    Phase 1A UI then 1B backend, 10 to 16 weeks in total :p1, after p0, 16w
    Launch gate :milestone, g1, after p1, 0d
    One quarter baseline observation :base, after g1, 13w
    Gate 2 :milestone, g2, after base, 0d
    section Automation
    Phase 2 estimate 12 to 20 weeks :p2, after g2, 20w
    Gate 3 :milestone, g3, after p2, 0d
    section Ecosystem
    Phase 3 core estimate 12 to 20 weeks :p3, after g3, 20w
    AI conditional estimate 6 to 12 weeks :ai, after g3, 12w
```

## Responsibility map (RACI)

`A` owns the decision; `R` does the work; `C` is consulted; `I` is informed. “Security owner” and “operations owner” are roles to assign, not named people. Partner representatives are consulted when their role is affected. [Sources: phase-plan request §Cross-phase sections](prompts/phase-plan.prompt.md#3-write-docsphasesmd-with-this-structure); [PRODUCT.md §§Users, Capabilities and Constraints](PRODUCT.md#users).]

| Decision or delivery | Product owner | Partner admin | Partner sales | Partner finance | Partner marketing | Melp channel manager | Melp finance approver | Melp brand approver | Melp program admin | Engineering owner | Security owner | Operations owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Architecture, ORM and environments | A | I | I | I | I | C | C | I | C | R | C | R |
| UI direction and accessibility approval | A | C | C | C | C | C | I | R | C | R | C | C |
| Module UI review (each Phase 1A phase) | A | C | C | C | C | C | I | R | C | R | C | I |
| Module backend and admin-API acceptance (each Phase 1B phase) | A | I | I | I | I | C | C | I | C | R | C | C |
| Signed track schedules and price book | C | I | I | C | I | R | A | C | R | I | I | I |
| Partner onboarding and role access | A | C | I | I | I | R | I | I | R | R | C | C |
| Deal review and shared workspace rules | A | C | C | I | I | R | C | I | C | R | C | I |
| Commercial rule changes (rates, prices, policies) | C | I | I | I | I | C | A | I | R | R | C | I |
| Ledger, payouts and reconciliation | C | I | I | C | I | C | A | I | C | R | C | R |
| Brand asset approval and revocation | C | I | I | I | C | C | I | A | R | R | I | I |
| Distributor consent and MSP isolation | A | C | C | I | I | R | C | I | R | R | C | C |
| API, integration and sandbox security | C | C | I | I | I | C | I | I | R | R | A | R |
| AI permission and rollout review | A | C | C | C | C | C | C | C | R | R | R | C |

## Open questions and decision owners

The first four rows are explicit open questions in [PRODUCT.md §Capabilities and Constraints](PRODUCT.md#capabilities-and-constraints). The others come from its identity, brand and accessibility requirements or the [tech stack review §Operations and open questions](TECH_STACK_AI_READINESS.txt). The owner role must record the answer and evidence before the listed phase or gate.

| Open question | Owner role | Blocks |
| --- | --- | --- |
| What are the final commission/discount rates and signed track schedules? All figures in the request are **proposed, pending finance**. | Melp finance approver with program admin | Launch gate, Phase 1 publication |
| What are Redington and Tata Tele's contract and operating models? They are only described as working with Melp. | Melp program admin with legal owner | Their Phase 1 accounts; Gate 2 automation |
| Which data-hosting and data-residency regions are approved? | Security owner with operations owner | Phase 0 production environment; provider choices |
| What is the finance-approved price book, given the current public-pricing contradiction? It is entered as approved rule versions. | Melp finance approver | Launch gate, quotes and orders |
| At which event is each track's rate locked (for example quote approval or cash collection)? | Melp finance approver with legal owner | Launch gate, Phase 1 calculations |
| Who may draft and who may approve each rule kind? | Melp finance approver with program admin | Launch gate, Phase 1 commercial rules |
| What is the FX policy and which payout currencies are supported? | Melp finance approver | Launch gate, Phase 1 ledger |
| Does Melp identity support the required OIDC flow, and do partner organizations need enterprise SSO/SCIM? | Melp program admin with security owner | Deferred from Phase 0 by [ADR 0008](adr/0008-phase-0-email-password-login.md) (Phase 0 uses email and password); decide before the Launch gate |
| Which hosting option meets region, cost, networking, availability and compliance needs? | Operations owner with security owner | Phase 0 deployment pipeline |
| Which holidays and time zone define the 2-business-day deal target? | Melp channel manager | Launch gate and Phase 1 deadline behavior |
| What are backup/restore targets, secret storage and rotation policies? | Operations owner with security owner | Phase 0 production readiness |
| Where are the supplied official logo files, and who signs the visual direction? | Melp brand approver with product owner | Later product review; Phase 1 UI |
| Which e-signature, email and S3 configuration satisfies retention, residency and scoped access? | Operations owner with security owner and program admin | Phase 1 onboarding, notices and files |
| Which payout countries, tax forms, currencies and cash flow are approved, and does Tipalti or Stripe Connect fit? | Melp finance approver | Phase 1 manual eligibility rules; Phase 2 automation |
| What consent language and contracts govern distributor sub-reseller access and service-provider tenants? | Melp program admin with legal and security owners | Phase 2 hierarchy and MSP console |
| What are the Build-tier thresholds and API security review criteria? | Melp program admin with security owner | Gate 3 |
| Which model region, retention terms and evaluation thresholds permit AI over partner data? | Security owner with product owner | Conditional AI phase rollout |

## Decision log

Dates below are when the supplied project sources record the choice; they are not invented contract or release dates. An unresolved option is explicitly labelled open. [Sources: PRODUCT.md §§Stack, Brand Commitments](PRODUCT.md#stack); [tech stack review](TECH_STACK_AI_READINESS.txt); [phase-plan request §Decisions already made](prompts/phase-plan.prompt.md#2-decisions-already-made-do-not-reopen-them).]

| Recorded | Decision or status | Evidence / next action |
| --- | --- | --- |
| 2026-12-05 | Tailwind CSS v4 with Melp tokens; Astryx reversed and excluded. | `PRODUCT.md` §Stack. |
| 2026-12-05 | Partner Center is a functional reference only; Melp's own brand leads the visual design. | `PRODUCT.md` §Brand Commitments. |
| 2026-12-05 | Familiar CRM craft and simplicity is the bar; no mockup or feature UI is approved. | `PRODUCT.md` §Brand Commitments; Home mockup is exploratory. |
| 2026-12-05 | Four motions and three tiers govern the program; proposed economics await finance. | This request §Program; signed schedules remain a launch prerequisite. |
| 2026-12-05 | Phase order and gates: Phase 0, Launch, Phase 1, Gate 2, Phase 2, Gate 3, Phase 3 with later AI. | This request §§Phases, Structure. **Superseded for Phase 1 on 2026-12-10** (next row). |
| 2026-12-05 | Working architecture is one TypeScript monorepo with portal, admin and API; PostgreSQL is the source of truth. | Tech stack review; reconcile the stale proposal wording in `PRODUCT.md`. |
| 2026-12-05 | AI search starts later on pgvector in PostgreSQL; a dedicated vector store requires measured need. | Tech stack review §AI readiness. |
| 2026-12-05 | Commercial values are admin-configurable, versioned, effective-dated data with two-person approval; calculation types and scope precedence stay in code. | [ARCHITECTURE.md §7](ARCHITECTURE.md#7-commercial-rules-how-admins-change-commission-and-pricing), agreed by Claude and Codex CLI. |
| 2026-12-10 | Phase 1 sequencing: UI first, one module per phase. 11 modules; Phase 1A (UI-1 … UI-11), then Phase 1B (B-1 … B-11) in the same order; the commercial-rules lifecycle is built by B-4; the Launch gate moves after Phase 1B, before pilot access. Order: Phase 0, Phase 1A, Phase 1B, Launch, Gate 2, Phase 2, Gate 3, Phase 3. | Owner decision; agreed by Claude and Codex CLI over four evidence-backed rounds. |
| Open | Lock points per track; rule approval rights; FX policy; hosting; payout provider; enterprise SSO; e-signature/email choices. | Named owner decisions before their dependent releases. |
