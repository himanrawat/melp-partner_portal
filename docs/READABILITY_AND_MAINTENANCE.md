# Readability and maintenance guide

This guide is for everyday changes to the current codebase. Read [AGENTS.md](../AGENTS.md) for the required code standards and [CODE_STRUCTURE.md](CODE_STRUCTURE.md) for module boundaries and the longer term architecture. The root `AGENTS.md` takes precedence over older portal component placement examples in the structure guide. Portal work also follows [apps/portal/AGENTS.md](../apps/portal/AGENTS.md).

## Current code map

| Area            | Where to start                                                               | Keep in mind                                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Portal routes   | `apps/portal/src/app/[locale]/`                                              | Pages and layouts compose screens, load account data, and provide loading and error states.                                                                                  |
| Portal UI       | `apps/portal/src/components/` (existing), `apps/portal/src/component/` (new) | Search existing components before adding one. The singular `component/` root is the current rule for **new** portal UI. Move a legacy component only when safe and in scope. |
| API calls       | `apps/portal/src/lib/api/`                                                   | Keep server and browser access separate; validate responses with shared contracts.                                                                                           |
| Localized copy  | `apps/portal/src/i18n/messages/`                                             | Product text belongs in `next-intl` messages for every supported locale.                                                                                                     |
| API modules     | `apps/api/src/modules/`                                                      | Controllers expose HTTP, services/use cases coordinate work, and other modules use public providers.                                                                         |
| API platform    | `apps/api/src/platform/`                                                     | Shared technical concerns such as authentication, database access, errors, worker runtime, and logging.                                                                      |
| Shared packages | `packages/contracts/`, `packages/kernel/`, `packages/db/`, `packages/ui/`    | Contracts define network shapes; kernel owns pure money and rounding logic; database owns schema; UI holds shared styling.                                                   |

`packages/ui/src/index.ts` currently exports no components. Do not assume that a portal component is already shared across apps. Search its actual consumers before moving it there.

## Make each change easy to follow

1. **Trace the path through the feature.** For a portal change, start at the route, follow its imported component, then the API helper, contract, API controller, service, and tests as applicable. For an API change, trace from the controller to its data access and the response contract. Check callers before changing a public type or prop.
2. **Find the owner of each value.** Account and business data come from the API; rates, limits, and deadlines come from their owning rule or configuration; product copy comes from message files; visual values come from theme tokens. Keep preview data in clearly named preview or test files.
3. **Keep one reason to change per file.** A route should describe the screen, a component should own a clear UI behavior, and a helper should express one calculation or transformation. Extract a smaller component when it has its own state, behavior, accessibility contract, or repeated markup. Do not split a trivial element merely to create a file.
4. **Use names that explain intent.** Prefer domain names such as `activeMembership` and `approvalStatus` over short names that require the reader to reconstruct meaning. Name non-obvious constants and explain their source. Add comments for _why_ a constraint exists, not a line-by-line account of the code.
5. **Make branches and failure states visible.** Use early returns and named helpers for complex conditions. Keep nested ternaries and nested template strings out of production code. Validate external input at the boundary and handle loading, empty, error, and success states.
6. **Preserve the public surface.** Frontend feature consumers should use the feature's `index.ts` where one exists. API modules should use exported NestJS providers and public types, rather than importing another module's repository or private file. Follow the dependency rules in [CODE_STRUCTURE.md](CODE_STRUCTURE.md).

## Portal component workflow

Before creating or adapting a component, search the affected feature, its callers, `apps/portal/src/components/`, `apps/portal/src/component/` if it exists, and `packages/ui/src/`. Reuse an existing component with a clear prop or variant when it serves the same purpose. Put a genuinely new portal UI component under `src/component/<feature>/`; leave routes in `app/` and non-UI logic in its owning module.

Define props as `Readonly<Props>` or readonly fields, including nested collections that the component does not mutate. Use stable domain keys in lists. Prefer native links, buttons, labels, headings, and tables, and retain visible keyboard focus. A chart or custom widget needs a readable text alternative and deliberate keyboard behavior.

The `components/corbel/`, `analytics-bento/`, `finance-bento/`, and `web3-bento/` folders include reference dashboards. [TEMPLATES.md](../apps/portal/src/components/TEMPLATES.md) documents their preview status. For example, `corbel/data/dashboard.ts` contains a fixed year and sample revenue, and `corbel/dashboard/revenue-chart.tsx` reads those values and includes English labels. They are useful as design references; before using a piece on a product route, supply real data through typed props, move visible text to messages, map styling to shared tokens, and check RTL and accessibility. The live Home route demonstrates a safer boundary: it supplies account values and gates its populated preview to development.

Keep a component's data shape separate from its rendering when the data has its own rules. A chart component should receive data, labels, and formatter or locale context from the owning feature; it should not import an unrelated dashboard fixture. If the data can be absent, show an explicit empty state instead of invented metrics.

## API and shared code workflow

Use schemas in `packages/contracts` for request and response data. Do not expose database row types as network contracts. Keep tenant checks, authorization, audit, and outbox writes at the use-case boundary as described in [CODE_STRUCTURE.md](CODE_STRUCTURE.md). For money, use `packages/kernel` and the approved commercial rule; do not calculate with ad hoc floating-point rates.

If a function takes several related values, pass a typed options object. Keep one use case or transformation per focused function and extract named helpers when a reader has to track several conditions at once. Use explicit return types on exported boundaries. Avoid `any` and unexplained casts; when an external library requires a cast, document the boundary and validate what can be validated.

## Review a change

- [ ] I read the affected code, callers, types, messages, tokens, and relevant tests before editing.
- [ ] The change follows existing exports and does not duplicate a component or helper.
- [ ] Product data, dates, rates, limits, copy, and theme values come from their owners; preview fixtures stay in preview paths.
- [ ] Props and data shapes are readonly where appropriate; changing lists use stable keys.
- [ ] Functions and conditions are named clearly; branches, validation, and empty/error states are understandable.
- [ ] Interactive elements are semantic, keyboard usable, and visibly focused; images and charts have appropriate text alternatives.
- [ ] Locale-aware navigation, translations, RTL layout, and Unicode text handling are correct where relevant.
- [ ] The diff contains only the intended change, and a new convention is reflected in the relevant documentation.

## Verify at the right scope

Read the scripts in the affected package before running checks. For a portal-only change, run `pnpm --filter @melp/portal typecheck`, `pnpm --filter @melp/portal lint`, and the relevant portal test. Use the corresponding `@melp/api` or package commands for other areas. Shared contracts or import boundaries warrant `pnpm boundaries` and checks in each affected consumer. Use integration tests for behavior that depends on PostgreSQL, Redis, or tenant isolation. The root `pnpm check` is the full typecheck, lint, boundary, test, and build gate.

This checklist is a review aid. Some rules are enforced by TypeScript, ESLint, or dependency-cruiser; others, such as avoiding invented product values, require human review.
