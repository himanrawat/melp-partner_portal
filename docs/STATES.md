# Empty, error and other states (`StatePanel`)

**Audience:** every developer and AI coding agent changing portal UI. **Status:** in use since 12 December 2026.

Every data view in the portal shows its non-data states with one component, `StatePanel` in `apps/portal/src/component/state/`. Do not write a new empty, error, no-access, not-found, locked, pending or success block by hand. If none of the existing kinds fits, add a kind (section 5) using the prompt in [prompts/state-panel.prompt.md](prompts/state-panel.prompt.md).

Live preview of every state, in every palette and theme: `/templates/states` (dev server only).

## 1. The pattern

Each state has four parts, always in this order, stacked and centred (the pattern most product empty states follow; there is no side-by-side layout):

1. **An explanatory illustration** ("product snapshot"): a small, word-free slice of the portal caught in that state, such as the half-filled deal form, the failed toast over a greyed chart, or the tier bar a third full. It shows what will be here or what went wrong; it is decorative (`aria-hidden`) and never carries meaning alone.
2. **A heading** that says what is (or is not) here.
3. **A description**: why, and what fills or fixes it. Never show a zero as a result.
4. **The step forward**: one primary action, at most one alternative. Some states (a tab with nothing yet, an in-progress reconciliation) have no action.

Optional **detail** line underneath: last refresh, a support reference.

## 2. Kinds and when to use them

| `kind`       | Use when                                                            | Tone            | Typical action        |
| ------------ | ------------------------------------------------------------------- | --------------- | --------------------- |
| `empty`      | Nothing exists yet (first run, nothing assigned, nothing to act on) | palette primary | Create the first item |
| `noResults`  | Filters or search hide everything                                   | palette primary | Clear filters         |
| `loadFailed` | A read failed; the outage is not the person's fault                 | danger          | `RetryButton`         |
| `noAccess`   | Role, pilot grant or session does not allow this view               | warning         | Request access        |
| `notFound`   | The record or page does not exist                                   | palette primary | Search, or go Home    |
| `locked`     | A gate the person can clear (next tier, missing step)               | warning         | See criteria          |
| `pending`    | Someone else has the next step (review, reconciliation)             | palette primary | What happens next     |
| `success`    | An action just completed                                            | success         | View the result       |

Tones come from Corbel palette tokens (`--cb-primary`, `--cb-down`, `--cb-warn`, `--cb-up` and their `-soft` pairs), so Mono, Pastel, Ocean and Sage, light and dark, all recolour the scenes with no extra assets.

## 3. Usage

```tsx
import { StatePanel } from "../state/state-panel";
import { RetryButton } from "../state/retry-button";

<StatePanel
  kind="loadFailed"
  size="compact" // optional: smaller scene for cards, popovers, table bodies
  headingLevel={3} // 1 whole page, 2 page section (default), 3 inside a card or table
  live // role="status": the state replaced content in place
  headingId={LIST_HEADING} // with focusableHeading, a view can move focus to the heading
  focusableHeading
  title={t("errorTitle")}
  description={t("errorBody")}
  actions={<RetryButton label={tCommon("retry")} onRetry={onRetry} />}
  detail={<time dateTime={at}>{t("lastRefresh", { time: fmt.moment(at) })}</time>}
/>;
```

Rules:

- **Copy** comes from the caller's `next-intl` messages. The component and its illustrations contain no words (except the `404` status code), so they need no translation and mirror for right-to-left locales.
- **Buttons**: primary red (`m-btn m-btn-primary`) only for the one main action on the page, for example "Register a deal" on an empty Deals page. Otherwise `m-btn m-btn-ink` for the step forward and `m-btn` or `m-btn-quiet` for the alternative. Use `RetryButton` for every retry; it keeps focus while busy (`aria-disabled`).
- **Containers**: wrap the panel in the surface the view already uses (`Land` with `cb-pane`, a table body, a popover). The panel brings no card of its own.
- **Focus**: when a state replaces a list or section the person was in, pass `headingId` and `focusableHeading` so the view can move focus to it, as the list views already do.
- **Inline notes are not states.** A one-sentence note inside a working form or card (for example a locked onboarding gate step, a "not connected" footer) stays as text. Use `StatePanel` when the state replaces the content of a view, section, table body or popover.

## 4. Where it is used

Deals, Customers, Quotes, Earnings, Brand, Affiliate links and Support lists and sections, Team, Onboarding, the Home Action Center, the notifications popover, the workspace error page, and the locale `error` and `not-found` pages. Search for `StatePanel` to see each call.

Not migrated yet: `component/enablement/` (in progress in a parallel change when this guide was written) and `components/partner-home-plan/` (a reference template). Migrate them when you next touch them.

## 5. Adding a kind or a scene

Only add a kind when none in section 2 describes the situation. Choosing a near kind with the right copy is usually better than a new kind.

To add one, give an agent the prompt in [prompts/state-panel.prompt.md](prompts/state-panel.prompt.md), or follow the same steps by hand:

1. Add the kind to `STATE_KINDS` and `STATE_TONE` in `state-kind.ts`, and extend `state-kind.test.ts`.
2. Add a scene function in `state-illustration.tsx` and a `case` in `Scene` (the switch is exhaustive, so the type check fails until you do).
3. Add a sample to `fixtures/states.ts` so `/templates/states` shows it.
4. Run `pnpm --filter @melp/portal typecheck`, `lint` and `test`, and check the preview in every palette, light and dark.
