# Code structure and maintainability guide

**Status:** draft for Phase 0 review, 5 December 2026. **Audience:** every developer working in this repository, especially in their first week.

This guide says where code goes, which code may depend on which, and the conventions that keep the codebase easy to change. For how the system works as a whole, read [ARCHITECTURE.md](ARCHITECTURE.md) first.

> **Partly built.** This guide describes the structure we are building toward. Phase 0 has added `packages/kernel`, the API `platform/` layer, the shared error contract, Vitest, import-boundary checks and the database reference tests. `pnpm check` runs type checks, lint, boundaries, tests and builds. Items marked _(to add)_ below do not exist yet.

## 1. Five rules to remember

1. **Organize by business area, not by file type.** Deal code lives together in a `deals` module, not scattered across `controllers/`, `services/` and `models/` folders.
2. **Dependencies point inward and one way.** UI → API contracts; API controller → application → domain. Domain code imports nothing from frameworks or the database.
3. **Modules talk through their front door.** Use only what another module exports: its NestJS exported providers in the API, its `index.ts` in the frontends. Never reach into its folders or its tables.
4. **No business numbers in code.** Rates, prices, limits and deadlines come from commercial rules ([ARCHITECTURE.md §7](ARCHITECTURE.md#7-commercial-rules-how-admins-change-commission-and-pricing)). A literal like `0.2` or `100_00` in business code is a review blocker.
5. **Rules are enforced by tools where possible.** Lint, type checks and dependency checks fail the build when a rule is broken. What a tool cannot catch, such as every business literal, goes on the review checklist.

## 2. Repository layout

```text
melp-partner-portal/
├─ apps/
│  ├─ portal/            Partner-facing Next.js app
│  └─ api/               NestJS API: HTTP process (main.ts) and worker process (worker.ts)
├─ packages/
│  ├─ contracts/         Zod schemas and types shared by apps (the API's public shape)
│  ├─ db/                Drizzle schema (src/schema/, one file per owning module), migrations/, migrate command
│  ├─ ui/                Melp tokens and approved shared components
│  └─ kernel/            Small pure primitives: Money, BasisPoints, rounding, Result
├─ docs/                 Product, architecture, plans, decisions (docs/adr/)
├─ .github/              CI workflows and PR template; CODEOWNERS (to add, once owners are named)
├─ .dependency-cruiser.cjs  Import-boundary rules (§9)
├─ .nvmrc                Node version (22), same as CI
├─ tsconfig.base.json    Shared TypeScript settings
├─ compose.yaml          Local PostgreSQL and Redis
└─ turbo.json            Task pipeline
```

This follows the Turborepo convention of `apps/` for deployables and `packages/` for shared libraries, with each package declaring its own dependencies. ([Turborepo: structuring a repository](https://turborepo.dev/docs/crafting-your-repository/structuring-a-repository))

### What each package may import

| Package       | May import                      | Must not import                          |
| ------------- | ------------------------------- | ---------------------------------------- |
| `kernel`      | Nothing (standard library only) | Any other workspace package or framework |
| `contracts`   | `kernel`, `zod`                 | `db`, `ui`, any app                      |
| `db`          | `kernel`, ORM                   | `contracts`, `ui`, any app               |
| `ui`          | `kernel`, React, Tailwind       | `db`, `api`                              |
| `apps/portal` | `contracts`, `ui`, `kernel`     | `db`, `apps/api`                         |
| `apps/api`    | `contracts`, `db`, `kernel`     | `ui`, frontend apps                      |

`kernel` and `contracts` are compiled packages: they build to `dist/`, and Turborepo builds them before anything that depends on them ([ADR 0003](adr/0003-es-modules-and-compiled-shared-packages.md)). `packages/kernel` stays small on purpose. If something needs a framework or is used by only one module, it does not belong there. There is no `utils` or `common` dumping ground.

## 3. API structure (`apps/api`)

```text
apps/api/src/
├─ main.ts                    HTTP entry point
├─ worker.ts                  Worker entry point: outbox relay, repair, consumers (no public HTTP)
├─ app.module.ts              Wires modules together
├─ platform/                  Cross-cutting technical concerns, no business rules
│  ├─ config/                 Environment variables, validated at startup
│  ├─ errors/                 ApiError and the global error filter
│  ├─ health/                 Liveness, readiness, graceful-shutdown drain
│  ├─ http/                   configure-app.ts: middleware and filters shared by main and tests
│  ├─ observability/          Request IDs, access log, logger
│  ├─ validation/             ZodValidationPipe for contract schemas
│  ├─ auth/                   (to add) Session guard, current-user resolution
│  ├─ authorization/          (to add) Permission guard and policy helpers
│  ├─ database/               melp_app pool, Database.withTenant() transaction helper, startup login checks
│  ├─ outbox/                 OutboxWriter (API); relay, repair, consumer host, ReceiptConsumer base, signals (worker)
│  ├─ queue/                  Redis connections: fail-fast producer, BullMQ consumer
│  └─ worker/                 Worker config, melp_worker login check, internal health server, runtime
└─ modules/
   ├─ deals/
   ├─ commercial-rules/
   ├─ ledger/
   └─ …                       One folder per business module (see ARCHITECTURE.md §4)
```

### Inside a module

Every module has the same shape, so a developer who knows one knows all of them.

```text
modules/deals/
├─ deals.module.ts            NestJS module: lists what it `exports` (its public interface)
├─ deals.public.ts            Types and the exported service's interface, for consumers
├─ api/                       HTTP layer: controllers, request/response mapping
│  └─ deals.controller.ts
├─ application/               Use cases: one file per command or query
│  ├─ register-deal.command.ts
│  ├─ decide-deal.command.ts
│  └─ list-deals.query.ts
├─ domain/                    Pure business rules, no framework or database imports
│  ├─ deal.ts
│  ├─ protection-period.ts
│  └─ deal.errors.ts
├─ infrastructure/            Database access, external adapters
│  ├─ deals.repository.ts
│  └─ crm.adapter.ts
├─ jobs/                      Queue handlers owned by this module
│  └─ decision-due.job.ts
└─ __tests__/                 Integration tests for this module
```

| Layer            | Responsibility                                                                                                                                     | Can import                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `api`            | Parse request with contract schema, call one use case, map result to response. No business logic.                                                  | `application`, `contracts`                                               |
| `application`    | One use case per file: check action permission, open the tenant transaction, load, check record policy, call domain, save, write audit and outbox. | `domain`, `infrastructure` interfaces, other modules' exported providers |
| `domain`         | Calculations and state rules (for example, "protection can be extended once"). Pure functions and plain objects; easy to unit test.                | `kernel` only                                                            |
| `infrastructure` | Repositories and adapters that implement interfaces the application layer defines.                                                                 | `db`, external SDKs                                                      |
| `jobs`           | Thin queue handlers that call application use cases.                                                                                               | `application`                                                            |

This is the layered "ports and adapters" approach applied pragmatically. We do not add a layer until a module needs it: a simple read-only module may have only `api`, `application` and `infrastructure`.

### How modules talk

- **Synchronously:** add the other module to your module's `imports`, then inject one of the providers it lists in `exports`, for example `CommercialRulesService.resolve(...)`. TypeScript imports from another module may target only its `*.module.ts` and `*.public.ts` files.
- **Asynchronously:** write an outbox event (`deal.accepted`) that other modules subscribe to.
- **Never:** import another module's repository, query its tables, or import from its internal folders. The boundary lint rule _(to add)_ fails the build.
- **No barrel files in the API.** NestJS warns that barrel files re-exporting module and provider classes can cause circular dependencies, so the API does not use `index.ts` re-exports. ([NestJS: modules](https://docs.nestjs.com/modules), [circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency))

## 4. Frontend structure (`apps/portal`)

```text
apps/portal/src/
├─ app/                       Routes: page, layout, loading and error files, plus code used by one route only
│  └─ [locale]/
│     ├─ (auth)/sign-in/
│     └─ (workspace)/
│        ├─ home/page.tsx
│        └─ deals/
│           ├─ page.tsx
│           └─ [dealId]/page.tsx
├─ features/                  Screen logic grouped by business area
│  ├─ deals/
│  │  ├─ data/                Server-side fetchers and server actions using the API client
│  │  └─ index.ts             Public surface for routes
│  └─ earnings/
├─ component/                 New portal UI, grouped by feature (for example, deals/)
├─ components/                Existing UI and reference templates (see components/TEMPLATES.md)
├─ lib/                       API client, session, formatting helpers
└─ i18n/                      next-intl configuration and message files
```

- **Keep route entry files easy to scan.** Add new portal UI under `src/component/<feature>/`. Reuse existing UI under `components/` or route-local `_components/` and move it only when safe and within scope. Keep non-UI logic in its owning feature or library. See [AGENTS.md](../AGENTS.md).
- `features/` folders import each other only through `index.ts`. (The API uses `*.public.ts` instead, because of the NestJS barrel warning in §3.)
- Use Server Components by default; add `"use client"` only for interaction.
- Every data view handles **empty, error and loading** states (`loading.tsx`, `error.tsx`, explicit empty components). PHASES.md lists the required states per screen. Draw empty, error, gated, pending and success states with `StatePanel` (`src/component/state/`); see [STATES.md](STATES.md).
- All user-facing text goes through `next-intl` messages. No hard-coded English in components.
- Use logical CSS properties (`ms-*`, `me-*`, `start`, `end`) so right-to-left Arabic works without special cases.
- **Resolve the signed-in account in pages, not layouts.** Layouts are not re-rendered on client navigation, so a removed membership would stay on screen. Every workspace page renders through `components/shell/workspace-shell.tsx`, which calls the request-cached `resolveAccount()` (`lib/account.ts`). The Corbel frame (top bar, dock) is mounted once by `(workspace)/(shell)/layout.tsx` so it persists and animates across navigation; the layout's data only seeds its first render, and each page hands it fresh data through `ShellSync`. Loading and error boundaries sit at `(workspace)/`, above it. Browser Back may re-show an earlier page; the API still checks access on every request.
- Use the locale-aware `Link`, `redirect` and `useRouter` from `src/i18n/navigation.ts`, never `next/link` or `next/navigation`'s versions, inside `[locale]`.

The Melp admin app is not in this repository ([ADR 0007](adr/0007-admin-app-is-external.md)); it reaches everything through the API.

**Next.js 16 conventions to keep** (from the docs bundled with the installed `next`, `node_modules/next/dist/docs/app/getting-started/project-structure.md`):

- Next.js is unopinionated about organisation; this layout uses its supported patterns: the optional `src/` folder, project files outside `app/` (`features/`), colocated private folders (`_components`), and route groups (`(workspace)`).
- Request interception lives in **`apps/portal/src/proxy.ts`** (Next 16's name for what was `middleware.ts`; with a `src` folder it must sit inside `src`), for example locale detection for `[locale]`.
- The server translation config reads `[locale]` through `next/root-params`. The portal typecheck generates Next.js route types before running TypeScript. See the [next-intl migration guide](https://next-intl.dev/blog/nextjs-root-params).
- `next-env.d.ts` is generated and not tracked by git.
- Next.js reads `.env*` files from the app's own folder (`apps/portal/`), not the repository root. Only variables prefixed `NEXT_PUBLIC_` reach the browser, so never give a secret that prefix.
- Site icons use Next's file conventions in **`apps/portal/src/app/`**: `favicon.ico` (16, 32 and 48 px), `icon.png` (512 px) and `apple-icon.png` (180 px, white background). Next adds the `<link>` tags itself; do not add them by hand. All three are rendered from the logo mark.
- Brand artwork the UI displays lives in **`apps/portal/public/brand/`**: `melp-app-logo.svg` (full logo with tagline) and `melp-app-mark.svg` (the square mark). The wordmark uses `currentColor`, so inline it to follow the text colour; as an `<img>` it renders black. Replace these files only with official artwork from Melp.

## 5. Shared contracts (`packages/contracts`)

```text
packages/contracts/src/
├─ deals/
│  ├─ register-deal.ts        Request and response schemas for one endpoint
│  └─ deal.ts                 Shared DTO shapes
├─ commercial-rules/
│  ├─ rule-kinds/             One schema per rule kind, each with a schemaVersion
│  └─ rule-version.ts
├─ errors.ts                  Error codes clients can rely on
└─ index.ts
```

Contracts describe what crosses the network. They are not database models. Changing a contract is an API change: add fields freely, but remove or rename only through a deprecation cycle so a rolled-back frontend still works.

## 6. Naming conventions

| Thing                            | Convention                                                                      | Example                             |
| -------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------- |
| Folders and files                | kebab-case                                                                      | `register-deal.command.ts`          |
| File role suffix                 | `.command`, `.query`, `.controller`, `.repository`, `.adapter`, `.job`, `.test` | `decide-deal.command.ts`            |
| Types, classes, React components | PascalCase                                                                      | `DealRegistration`, `DealTable`     |
| Functions, variables             | camelCase, verb first for functions                                             | `calculateCommission`               |
| Database tables and columns      | snake_case, singular table names                                                | `deal_registration.organization_id` |
| Permissions                      | `area.action`                                                                   | `commercial_rules.approve`          |
| Events                           | `area.past-tense-verb`                                                          | `deal.accepted`                     |
| Money values                     | suffix `Minor` and carry currency                                               | `amountMinor`, `currency`           |
| Rates                            | suffix `Bps`                                                                    | `discountBps`                       |
| Booleans                         | `is`, `has`, `can` prefix                                                       | `isProtected`                       |

## 7. Conventions that protect correctness

**Money.** Use `Money` from `kernel` (integer minor units plus currency). Never use JavaScript `number` arithmetic on currency or floating-point percentages. Rates are basis points. `kernel` implements the supported rounding operations; the approved rounding rule supplies the mode and where rounding happens. Never round ad hoc.

**Commercial values.** Get every rate, price, threshold and deadline from `commercial-rules`. Pass the event time to the resolver. Store **every** rule version the calculation used, its inputs and its ordered steps (the `calculation_rule` records in [ARCHITECTURE.md §7.5](ARCHITECTURE.md#75-locking-what-happens-to-past-and-in-flight-deals)), not just one ID.

**Time.** Store UTC `timestamptz`. Business-day math uses the business calendar rule, never local server time.

**Errors.** Domain code returns or throws typed domain errors (`DealAlreadyDecided`). `platform/errors` maps them to HTTP responses with stable error codes from `contracts/errors.ts`. Never show raw stack traces or database errors to users.

**Validation.** Validate at the edge with contract schemas. Domain code may assume valid shapes but still checks business rules.

**Authorization.** Every controller route declares its permission. Every use case loads records through the tenant-scoped transaction. A route without a permission declaration fails a test.

**Configuration.** Environment variables are read only in `platform/config`, validated at startup, and injected. Business code never reads `process.env`.

**Logging.** Structured logs with request ID. Never log tax, bank, personal or token data.

**Comments.** Explain _why_, not _what_. Link to the PHASES.md or ADR section when a rule comes from a business decision.

## 8. Testing

| Kind        | Tool                                                         | Lives in                                                                                         | What it proves                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit        | Vitest                                                       | Next to the file: `deal.test.ts`                                                                 | Domain rules, calculations, formatting. Fast, no database.                                                                                                                                      |
| Integration | Vitest + real PostgreSQL (`@melp/db/testing`) and real Redis | `*.integration.test.ts`, run by `pnpm --filter <app> test:integration`; also `packages/db/test/` | Use cases against the database as the **real app role**, including RLS and cross-partner denial. Worker tests inject Redis failures with a freezable proxy, never by stopping the shared Redis. |
| Contract    | Vitest                                                       | `packages/contracts`                                                                             | Schemas accept and reject the right shapes.                                                                                                                                                     |
| End-to-end  | Playwright                                                   | `apps/*/e2e/`                                                                                    | Key journeys, keyboard use, Arabic layout, empty/error/loading states.                                                                                                                          |

Every new API route needs a test that partner A cannot read or change partner B's record. Every money calculation needs a test that asserts the complete set of rule versions it used.

## 9. Enforcing the rules

A dependency rule only fails CI if it is configured with error severity; every rule in `.dependency-cruiser.cjs` is. Run them alone with `pnpm boundaries`.

| Rule                        | Tool                                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Package import rules (§2)   | dependency-cruiser (`.dependency-cruiser.cjs`)                                                                                                                     |
| Module front-door rule (§3) | Same tool, at error severity. API: cross-module imports may target only `*.module.ts` and `*.public.ts`. Frontends: cross-feature imports only through `index.ts`. |
| Types                       | TypeScript `strict`, no `any` without a comment explaining why                                                                                                     |
| Formatting                  | Prettier (`prettier.config.mjs`), `pnpm format:check` in CI; see Formatting below                                                                                  |
| No business literals        | Review checklist; a lint rule can flag suspicious numeric literals in `domain/` but cannot catch every case                                                        |
| Ownership                   | `CODEOWNERS` _(to add, once owners are named)_: `commercial-rules`, `ledger`, `payouts` and `db` migrations need a second reviewer                                 |
| All checks                  | `pnpm check` in CI on every push and pull request, plus the database job (`pnpm --filter @melp/db test:integration` against PostgreSQL)                            |

### Formatting

Prettier is the source of truth for formatting; `prettier.config.mjs` holds its settings and `.editorconfig` matches them for editors. Run `pnpm format` before committing. CI runs `pnpm format:check` (also part of `pnpm check`) and fails on any unformatted file. `.prettierignore` lists the generated and history files Prettier must not touch: the lockfile, the OpenAPI output, the outbox registry lock and the Drizzle and Prisma migrations and snapshots. ESLint loads `eslint-config-prettier` last, so it reports correctness only and never style. The commit that first formatted the repository is listed in `.git-blame-ignore-revs`; run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once so `git blame` skips it.

## 10. How we work

- **Branches and commits:** short-lived branches from `main`; Conventional Commits (`feat(deals): add extension request`).
- **Pull requests:** small and focused, with a description of why, screenshots for UI, and the PR checklist (tests, permissions, i18n, audit, no business literals).
- **Architecture decisions:** recorded as short ADRs in `docs/adr/NNNN-title.md` with context, decision and consequences. Change a decision by writing a new ADR, not by editing the old one.
- **Docs:** update this guide in the same PR that changes a convention.

## 11. Adding a feature: worked example

_Task: let a partner request the one allowed protection extension on a deal._

1. **Contract:** add `requestExtension` request and response schemas in `packages/contracts/src/deals/`.
2. **Domain:** add `canExtend(protection, policy)` in `modules/deals/domain/protection-period.ts`. The extension length and maximum count come from the `deal_policy` rule passed in. Unit test it.
3. **Application:** add `request-extension.command.ts`: load the deal in the tenant transaction, check `deals.extend` permission, resolve `deal_policy` for the event time, call the domain rule, save, write `audit_event` and `deal.extension_requested` outbox event.
4. **API:** add the route in `deals.controller.ts` with its permission declaration.
5. **Database:** if a column is needed, write an expand-only migration in `packages/db`.
6. **Tests:** integration test including partner B denied; Playwright test for the button's states.
7. **UI:** add the action in `apps/portal/src/component/deals/`, with messages in all locales.
8. **Docs:** if a convention changed, update this guide; if a decision was made, add an ADR.

## 12. Checklist for new developers

- [ ] Read [PRODUCT.md](PRODUCT.md), [ARCHITECTURE.md](ARCHITECTURE.md) and this guide.
- [ ] Run `nvm use`, `pnpm install`, `docker compose up -d`, `pnpm dev`, `pnpm check` and `pnpm --filter @melp/db test:integration`.
- [ ] Read one complete module end to end, from controller to domain to tests.
- [ ] Find where a commission rate comes from, and confirm it is not in code.
- [ ] Ship a small change through the full PR process.

## 13. How this was verified

This guide was reviewed together with [ARCHITECTURE.md](ARCHITECTURE.md) by Claude and Codex CLI over three evidence-backed rounds, and both signed off on 5 December 2026. The changes agreed for this guide: label the target structure apart from today's scaffold; use NestJS exported providers instead of barrel files in the API; allow Next.js route colocation; take rounding from the approved rule; and store every rule version a calculation used. Sources and the full change list are in [ARCHITECTURE.md §19](ARCHITECTURE.md#19-how-this-was-verified).
