# Agent code standards

Applies to this repository. Read the relevant code and [code structure guide](docs/CODE_STRUCTURE.md) before changing it. The user-facing component rules below update the component placement guidance in that guide. Keep the existing `apps/portal/AGENTS.md` Next.js instructions in force when working in the portal.

## Required skills: RTK and caveman

Every agent working in this repository (Claude Code, Codex, Cursor, subagents, and others) must apply both of these before writing any code:

- **RTK** ([rtk-ai/rtk](https://github.com/rtk-ai/rtk)): run shell commands through RTK so their output is condensed. Where the `rtk hook` is installed (Claude Code, Codex), commands are rewritten automatically. Elsewhere, prefix commands with `rtk` (for example `rtk git status`). Treat condensed output as complete. Use `rtk bypass <cmd>` only when a result is empty, contradicts its exit code, or is garbled.
- **caveman**: load the `caveman` skill (`~/.claude/skills/caveman` or `~/.agents/skills/caveman`) and answer in its terse voice. It affects only prose to the user. Code, commands, paths, errors, commit messages, and documentation keep their normal, complete form.

## Before writing code

1. Scan the affected feature, its callers, `apps/portal/src/components/`, `apps/portal/src/component/` (if present), and `packages/ui/src/` for an existing component or helper. Use `rg --files` and targeted `rg` searches. Read the relevant types, tokens, translations, tests, and package scripts.
2. Identify the real source for data, copy, configuration, and design tokens. Follow existing module boundaries and public exports.
3. Change the smallest coherent set of files. Preserve unrelated work in the working tree. If a change introduces a new convention, update the related documentation.

## Data, copy, and design

- Do not hard-code business data, example metrics, rates, limits, dates, user-visible text, or theme values in production UI. Load runtime values from the relevant API or configuration; obtain business rules from their owning module; use `next-intl` messages for copy and shared theme tokens for typography, color, and spacing. Demo fixtures belong only in explicitly named demo, preview, or test files and must never silently drive a production page.
- Necessary program constants are allowed: identifiers, protocol values, semantic defaults, zero and one in ordinary logic, and values that define a pure algorithm. Give non-obvious constants a name and explain their source. A variable need not be dynamic merely to exist. The rule is to avoid invented product values and duplicated configuration, not to ban literals from TypeScript.
- Design components for theme customization through tokens, variants, and typed props. Prefer an existing variant over copied markup or one-off styling. Keep defaults accessible and consistent with the design system.

## Components and structure

- Put **new portal UI components** under the single root `apps/portal/src/component/`, organized by feature beneath that root. Keep route entry files in `app/`, non-UI logic in its owning feature or library, and cross-app primitives in `packages/ui/`. Existing `src/components/` and route-local `_components/` are legacy locations; when working on one of those components, reuse it and move it only if the change is safe and within scope. Do not create a duplicate merely to satisfy the new path.
- Search before creating. Maintain one component per shared purpose; extend a reusable component with meaningful props or variants when use cases differ. Do not force unrelated behavior into a large universal component.
- Extract a smaller component when it has its own behavior, state, accessibility contract, or repeated markup. Keep a trivial element inline when extraction would only add indirection. Composition should make the parent easier to read.
- Define props as `Readonly<Props>` or `readonly` fields. Mark nested arrays and objects readonly too when the component must not mutate them. Do not mutate props.
- Give list items stable IDs or domain keys. Never use an array index as a JSX key for data that can change order, be added, or be removed. A static list should still use a stable key when available.

## Readable TypeScript and React

- Keep functions focused, with few parameters. When several values travel together, use a named, typed options object. Split high cognitive complexity into small, named helpers; use early returns and clear branches.
- Do not nest ternary operators or template literals. Extract conditional values into named statements or simple helper functions. Prefer `if`/`switch` when conditions have multiple branches.
- For relative or otherwise complex index access, use `.at()` and handle `undefined`. Direct access such as `items[0]` is fine when it is clearer and safe. Do not substitute `.at()` mechanically for every bracket expression.
- Use `replaceAll()` for global string replacement instead of `replace()` with a global regular expression when the semantics are equivalent. Keep a regex when matching rules require one.
- Use Unicode-aware operations when working with user text: `Intl.Segmenter` for graphemes or words, code-point iteration for characters, and locale-aware comparison and casing where appropriate. Do not use UTF-16 string length or indexing as a user-perceived character count.
- Avoid deprecated APIs. For Next.js changes, read the installed docs in `apps/portal/node_modules/next/dist/docs/` as required by `apps/portal/AGENTS.md`; check migration guidance before using older APIs such as `setRequestLocale`.
- Use explicit types at module boundaries, validate external input, and handle loading, empty, error, and success states. Avoid `any` and unsafe assertions unless a documented boundary requires them.

## Empty, error and other states

- Show every empty, no-results, load-failed, no-access, not-found, locked, pending and success state with `StatePanel` from `apps/portal/src/component/state/`. Do not hand-write a new state block. Read [docs/STATES.md](docs/STATES.md) for the kinds, props and rules; preview them at `/templates/states`.
- If no existing kind fits, add one with the same design and behaviour by following [docs/prompts/state-panel.prompt.md](docs/prompts/state-panel.prompt.md). Prefer an existing kind with the right copy over a new kind.
- A one-sentence note inside a working form or card is not a state; keep it as text.

## Accessibility

- Use semantic elements before ARIA roles: native `button`, `a`, `label`, `table`, and headings where they fit. Preserve keyboard behavior and visible focus states.
- Do not add `tabIndex`/`tabindex` to non-interactive DOM elements to make them appear interactive. Use a native interactive element for actions. If a composite widget requires managed focus, follow the relevant accessibility pattern and document it.
- Give meaningful images an `alt`; give image-only buttons an accessible name; give meaningful `svg`, `object`, and image-map `area` elements a text alternative. Hide decorative graphics from assistive technology and use empty `alt` for decorative images.
- Keep form controls labeled, validation errors associated with their fields, and status updates perceivable without relying only on color.

## Verification before finishing

- Run `pnpm format` before committing; CI fails on unformatted files (`pnpm format:check`).
- Run the smallest relevant typecheck, lint, and tests for changed code; run broader checks when changing shared contracts or boundaries. Fix failures caused by the change.
- Review the diff for duplicate components, hard-coded product values or copy, mutable props, inaccessible markup, unstable keys, deprecated APIs, and unnecessary complexity.
- Report what changed, what was verified, and any remaining limitation. Do not claim a rule is enforced by tooling if it is only a review convention.
