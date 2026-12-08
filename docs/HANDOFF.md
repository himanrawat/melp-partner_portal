# Handoff: project status on 2026-12-06

This document is for whoever continues the Melp App Partner Portal. It says what has been built, what is left in Phase 0, and what has not started. The plan itself is [PHASES.md](PHASES.md); this file summarises progress against it. When the two disagree, PHASES.md and the ADRs win; update this file.

## 1. Snapshot

| Item | State |
| --- | --- |
| Branch | `phase-0/db-layer`, latest commit `e36137e` |
| Uncommitted | Staged: UI slice 1 (the portal, about 180 files), plus edits to the root `README.md`, `docs/CODE_STRUCTURE.md`, `pnpm-lock.yaml` and `pnpm-workspace.yaml`. Not staged: progress notes in `docs/PHASES.md`, the index line in `docs/README.md`, and this file (untracked). The owner commits; do not commit or push without being asked. |
| Current phase | Phase 0 (local foundations under ADR 0009). As of 2026-12-08, the [exit checklist](PHASES.md#exit-checklist) has 5 of 8 boxes checked; see the [local verification](phase-0-verification.md) and [accessibility](phase-0-accessibility.md) records. Final human reviews of the usable application remain. |
| Later phases | Launch gate, Phase 1, Gate 2, Phase 2, Gate 3, Phase 3 and the AI workstream: **not started** (Phase 1 has some groundwork, see §5). |
| Checks | On 2026-12-06, during UI slice 1: `pnpm check` (typecheck, lint, import boundaries, tests, build) passed with 22 portal tests; one test was added afterwards, and a separate portal run passed 23 of 23. Rerun both before relying on them. |

## 2. Running it

See the root [README.md](../README.md) for full detail.

```sh
source ~/.nvm/nvm.sh && nvm use 22
corepack pnpm install
docker compose up -d                 # PostgreSQL logins are created; the schema is not
pnpm --filter @melp/db migrate       # needs DATABASE_MIGRATION_URL; the API refuses an unmigrated database
pnpm dev                     # portal :3000, API :3002
pnpm --filter @melp/api dev:worker   # outbox worker, health on :3003 (internal only)
pnpm check
pnpm --filter @melp/db test:integration
```

- The API needs `DATABASE_URL`, `AUTH_DATABASE_URL` and `BETTER_AUTH_SECRET` in the root `.env` (the worker also needs `WORKER_DATABASE_URL`, `LEDGER_DATABASE_URL` and `REDIS_URL`) (see `.env.example`). The portal reads `apps/portal/.env` (see `apps/portal/.env.example`).
- To try the portal: sign up at http://localhost:3000/en/sign-up, then give the account a workspace with `pnpm --filter @melp/db add-dev-member <email> "<org name>" [role]`. Roles: `partner_admin`, `partner_sales`, `partner_finance`, `partner_marketing`.
- Template previews (reference only): http://localhost:3000/templates.

## 3. Decisions already made (do not reopen without a new ADR)

| ADR | Decision |
| --- | --- |
| [0002](adr/0002-commercial-terms-are-versioned-data.md) | Rates, prices, limits and deadlines are versioned data approved by a second person, never code. |
| [0003](adr/0003-es-modules-and-compiled-shared-packages.md) | ES modules; shared packages are compiled. |
| [0004](adr/0004-database-guarantees-as-reference-sql.md) | Database guarantees live in migrations and tests (the reference SQL is retired). |
| [0005](adr/0005-orm-drizzle.md) | Drizzle is the ORM, chosen after Drizzle and Prisma spikes (`spikes/orm/`). |
| [0006](adr/0006-transactional-outbox-and-worker.md) | Transactional outbox plus a separate worker process. Ledger step 4b now has a posting consumer and local integration tests; Phase 1 business producers are still to come. |
| [0007](adr/0007-admin-app-is-external.md) | Melp's admin app is a separate, existing app. It reaches everything through HTTPS API calls described by a published OpenAPI document. No admin screens in this repo. |
| [0008](adr/0008-phase-0-email-password-login.md) | Phase 0 sign-in is plain email and password (Better Auth). Deferred on purpose: Google/Microsoft OAuth, Melp OIDC and enterprise SSO, invitations, password reset, email verification, enforcing admin approval, staff sign-in, identity audit events and security hardening (throttling, password rules, cookie hardening). Do not treat these as bugs now. |
| [0009](adr/0009-local-phase-0-before-uat.md) | Complete local development before UAT, staging and live checks. |


Standing rules from the owner:

- Never hard-code business numbers (rates, prices, limits, deadlines). They come from commercial rules.
- Never log payloads, message bodies, stack traces or personal data. Known exceptions today: in local development the API logs some error stacks (`apps/api/src/platform/http/configure-app.ts`, `platform/errors/error.filter.ts`), and the dev-only `add-dev-member` CLI prints the email and organization name. Keep them dev-only.
- Keep Prisma telemetry disabled (spike only).
- Do not commit or push unless asked; do not stop processes the owner started; do not reinstall `node_modules` while the owner's dev servers run.
- Copy no HubSpot branding or real data; HubSpot captures stay local.
- **Review process:** every design and code change is reviewed by Codex before it is accepted. Send Codex the context, ask it to verify with proof, and iterate until both agree. Codex runs read-only:
  `codex exec -s read-only -c web_search=live -c model_reasoning_effort=high -o <out.md> - < <prompt.md>`

## 4. What is done

### Repository and CI
- pnpm workspace, Turborepo, dependency-cruiser import boundaries, Vitest.
- CI ([.github/workflows/check.yml](../.github/workflows/check.yml)): `pnpm check`, plus a database job (migrations from scratch, drift check, database tests).

### Database (`packages/db`)
- Drizzle schema, one file per owning module, in `packages/db/src/schema/`; migrations in `packages/db/migrations/`.
- Four database logins (`docker/postgres/init/01-roles.sql`), none able to bypass row-level security: `melp_app` (API), `melp_ledger` (ledger posting), `melp_worker` (outbox relay), `melp_auth` (Better Auth).
- Row-level security tenant isolation, with cross-partner denial tests in `packages/db/test/`.
- Tables: `organization`, `organization_membership` (role as constrained text), identity (`auth_user`, `auth_session`, `identity_link`, `auth_verification`), commercial rules (`rule_set`, `rule_version`, with version and second-approver constraints), ledger (`journal_entry`, `ledger_account`, `posting`), outbox (`outbox_event`, `outbox_receipt`, `outbox_consumer_block`).
- `deal_registration` in `tenancy.ts` is **a test fixture only**; Phase 1 replaces it with the real design.
- Dev-only CLI `add-dev-member` (`packages/db/src/cli/`).
- **No rule values are seeded in this repo's migrations.** (Whether any exist in another environment cannot be checked from here.) None may be entered until finance approves them.

### API (`apps/api`, NestJS)
- Platform layer in `src/platform/`: config, errors, validation, request IDs, health, graceful shutdown, `Database.withTenant()` / `withUser()`, `OutboxWriter`, queue, worker, observability hooks. The API refuses to start with a login that can bypass RLS.
- Auth: Better Auth email + password at `/api/auth/*`, a session guard, and `@Public` for open routes.
- Identity module (`src/modules/identity/`): `GET /me`, `GET /me/organizations`, `PUT /me/active-organization`, with integration tests.
- Worker (`src/worker.ts`): outbox relay, repair and consumers, with internal health on :3003.

### Shared packages
- `packages/kernel`: money in integer minor units, basis-point rates, rounding, result types.
- `packages/contracts`: Zod schemas for errors, health, identity and outbox, shared by the API and portal.
- `packages/ui`: styling entry point only; **no approved tokens or components** (they wait for design approval).

### Portal (`apps/portal`, Next.js 16, UI slice 1, uncommitted)
- Look: adapted from the **Corbel** template (21st.dev, MIT), with its colours mapped to the Melp brand: Ink #222020 and white lead, Red 600 #D42F25 only on the one primary action, Inter font. Reference copies of the templates are in `src/templates/`; `src/templates/README.md` records what was adopted and the rules for adopting more. Check Corbel's MIT copyright line before release.
- i18n: next-intl with 8 locales (en, ar, de, es, fr, hi, pt, vi), always prefixed (`/en/...`), Arabic right to left. All seven non-English catalogs now have translated drafts; `messages.test.ts` checks key parity, copy detection, interpolation and ICU formatting. Native-language review remains.
- Routes (`src/app/[locale]/`): sign-in, sign-up, account picker, Home, Settings, and "Planned for Phase 1" placeholders for Deals, Earnings, Brand requests and Team. Plus not-found, error, loading and a catch-all.
- Shell (`src/components/shell/`): `workspace-shell.tsx` resolves the account **on every page** (Next.js layouts are not re-rendered on client navigation). It handles: no workspace, no active account (goes to picker), role not allowed (Denied), and API unreachable (outage screen with retry). There is also a dock, top bar, account switcher, user menu, pill tabs and toasts.
- Role-aware navigation (`nav.ts`): admin sees all pages; sales sees deals; finance sees earnings; marketing sees brand.
- Data access (`src/lib/`): server calls forward the session cookie to `API_INTERNAL_URL`, and results are typed (ok, unauthenticated, failed, unavailable). Sign-in handles wrong credentials and rate limiting (429), and double-submits are blocked.
- Sign-in and sign-up also show Google, Microsoft and SSO buttons **for the visual design only** (`src/app/[locale]/(auth)/_components/sso-options.tsx`). They make no request; a click shows "not available yet". Real OAuth/SSO is still deferred by ADR 0008; when it is built, replace each button's click handler with the provider redirect. Before any public release that shows the Google button, its label must use Google Sans Medium (Google's branding rules); the logos in `public/brand/providers/` are the providers' own published files.
- **Deployment constraint:** the session cookie is host-only, so the portal and API must share one public hostname in production (documented in `apps/portal/.env.example`).
- Verified during development:
  - a full browser walkthrough of every state above, including revoked access, Arabic and 390px width;
  - an axe WCAG 2.1 AA scan of nine screens, with zero violations;
  - keyboard sign-in.

  These results are **not stored in the repo** (see §7).

## 5. What is left in Phase 0

The exit checklist is [PHASES.md](PHASES.md) "Phase 0 → Exit checklist". Recommended order (agreed with Codex):

1. **Decisions by people first.** Reconcile PHASES.md with ADR 0008. Exit box 7 needs staff sign-in, and box 4 needs Google/Microsoft sign-in, and the Phase 0 sections (around lines 24 and 60) still describe provider sign-in and invite acceptance as current work. ADR 0008 defers all of these: update ADR 0008, or the plan. Then the product owner records the architecture decision, and finance reviews the commercial-rules model.
2. **Visual direction.** Design and get approval (product, channel, brand) for the Home, deal and earnings concept screens with sample data, and the brand-request concept. Then move approved tokens and components into `packages/ui`.
3. **Data model gaps.** Build `audit_event` (audit log, including access-change audit and a scoped `GET /audit-events`), `permission_grant`, an application `role` table (today's `roles.ts` defines database logins only), `invite`, `document_access_metadata`, `rule_approval`, `calculation` and `calculation_rule`. Also build or rescope the audit-retention and restore-reminder jobs.
4. **Ledger posting service** (ADR 0006 step 4b).
5. **API contract.** Generate OpenAPI from the Zod contracts, publish it, and add a CI contract-drift check.
6. **Admin/staff API path**, consistent with the decision in step 1: endpoints to approve users and assign memberships, and how the admin app authenticates.
7. **Staging and operations.** Choose hosting (one public hostname for portal and API). Set up a staging environment, Sentry, OpenTelemetry, PostHog, feature flags, rollback, and a restore drill.
8. **Admin app checks.** The admin app calls a staff endpoint from its deployed origin and checks every Phase 0 operation against the published contract in staging.
9. **Accessibility and locales.** The seven catalogs and repeatable public-screen browser checks are in the repo. Run a native-language, screen-reader and full WCAG 2.1 AA review of the usable application.
10. **Baselines and evidence.** Collect the performance, accessibility and operations baselines in PHASES.md (Phase 0 testing and operations sections). Also get the representative partner/role matrix and the approved logo files.
11. **Tidy stale docs.** The root README "Workspace" section still says no sign-in or visual design exists. `PRODUCT.md` lines ~7–11 and ~81–83 have stale stack and locale status.

## 6. What has not started

| Stage | PHASES.md | What it needs | Groundwork in place |
| --- | --- | --- | --- |
| Launch gate | lines ~110–119 | Signed partner schedules; finance price book and policies as approved rule versions; named owners; Phase 0 complete; business calendar and escalation rules; lock points, draft/approve rights and FX policy. Mostly people's decisions. | Rule tables can hold the approved versions. |
| Phase 1, MVP (10–16 weeks) | lines ~121–242 | Onboarding (application, approval, e-signature, tax/bank, training); deals and referrals with manual CRM conflict checks; read-only Customers; manual Quotes & Orders; Earnings ledger; Enablement; Marketing kit and brand requests; Affiliate links; Support; Team & settings; admin endpoints; commercial-rules management (draft, preview, second-person approval, effective dating). | Identity, memberships, role-aware nav, Home/Settings shell, ledger and rule tables, outbox. No business module is wired in `apps/api/src/app.module.ts`. |
| Gate 2 | lines ~244–249 | A quarter of baseline metrics; Redington and Tata Tele contracts verified; documented demand for automation; current Phase 1 isolation, reconciliation and restore evidence. | None. |
| Phase 2, scale and automation (12–20 weeks) | lines ~251–347 | Distributor hierarchy; MSP console; self-serve ordering; automated invoices and payouts; MDF; CRM sync; tier auto-evaluation; API keys and webhooks; technology alliance. | Outbox and worker (base for webhooks and sync). |
| Gate 3 | lines ~349–353 | Build-tier thresholds; API security review process; Phase 2 controls review. | None. |
| Phase 3, ecosystem (12–20 weeks) | lines ~355–441 | Marketplace, developer portal and sandbox, partner directory, co-sell. | None. |
| AI workstream (conditional, 6–12 weeks) | lines ~443–525 | Partner-scoped hybrid search with pgvector, cited answers, typed actions. | pgvector tested in both ORM spikes only (`spikes/orm/*/test/vector.test.ts`). `packages/db` has no vector table. |

### Decisions that block the Launch gate or Phase 1
From PHASES.md "Open questions and decision owners" (line ~578):

| Decision | Owner |
| --- | --- |
| Final rates, discounts, signed track schedules; price book | Finance approver with program admin |
| Lock events; draft/approve rights; FX and currencies | Finance approver with legal owner / program admin |
| Deal-response time zone and holidays | Channel manager |
| Hosting and data region; backup/restore targets; secrets | Security with operations |
| Official logo files and visual sign-off | Brand approver with product owner |
| E-signature, email and file configuration; payout countries, tax forms, eligibility | Operations with security and program admin; finance approver |
| Redington and Tata Tele contract models for Phase 1 accounts | Program admin with legal owner |

The OIDC/SSO row in that table conflicts with the ADR 0008 deferral and needs a plan update.

## 7. Known gaps and cautions

- **Earlier review evidence is temporary.** The older Codex reviews, design notes and headless scripts (`ui1-a11y.mjs`, `ui1-states.mjs`, `ui1-loading.mjs`) are in a session scratchpad under `/private/tmp/claude-501/...`; walkthrough screenshots are Git-ignored. The new [repeatable public-screen check](phase-0-accessibility.md) is in the repo. Authenticated walkthrough and screen-reader evidence still needs to be recorded for final review.
- During one browser walkthrough a second session and an account switch appeared without explanation. The likely cause is activity in the real browser at the same time. Codex found no code path that switches accounts on its own. Watch for it.
- On a dev machine with an older Postgres volume, rerun `01-roles.sql` to create missing logins (see README).
- Stale `.next` route types can break `tsc`. Fix with `rm -rf apps/portal/.next/types apps/portal/.next/dev/types` and `next typegen`.

## 8. Where to find what

| Need | Look in |
| --- | --- |
| Product scope, users, brand and locale commitments | [PRODUCT.md](PRODUCT.md) |
| System design (tenancy §6, rules §7, ledger §8, background work §9, frontend §12) | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Where code goes, portal rules (§4), new-developer checklist | [CODE_STRUCTURE.md](CODE_STRUCTURE.md) |
| Plan, exit checklists, RACI, open questions, decision log | [PHASES.md](PHASES.md) |
| Decisions | [adr/README.md](adr/README.md) |
| Brand rules | [melp-brand_guidelines/index.html](melp-brand_guidelines/index.html) |
| Original planning request | [prompts/phase-plan.prompt.md](prompts/phase-plan.prompt.md) |
| ORM spike results | `spikes/orm/README.md` |
| Environment variables | `.env.example`, `apps/portal/.env.example` |
| PR checklist | `.github/pull_request_template.md` |
