# Prompt: add a state to `StatePanel` with the same design and behaviour

Use this when a screen needs an empty, error, gated, pending or success state that the existing `StatePanel` kinds do not cover. Copy everything below the line into an AI coding agent started at the root of this repository, and fill in the three bracketed lines first.

---

You are adding a new state to the Melp Partner Portal's shared state component. Match the existing design and behaviour exactly; do not invent a new visual style.

**The state to add:** [one sentence: what the person sees and why, for example "a quote has expired and must be requested again"]
**Where it appears:** [the view or file, for example `component/quotes/quote-detail.tsx`]
**The step forward:** [the action, or "none"]

## 1. Read first

1. `AGENTS.md` and `apps/portal/AGENTS.md`: code standards (they override your defaults).
2. `docs/STATES.md`: the pattern, the kinds and the rules.
3. `apps/portal/src/component/state/`: `state-kind.ts`, `state-illustration.tsx`, `state-panel.tsx`, `retry-button.tsx`, `fixtures/states.ts`, `state-dev-preview.tsx`.
4. The view where the state will appear, and its `next-intl` namespace in `apps/portal/src/i18n/messages/en.json`.

## 2. Decide: reuse or add

Check the kinds table in `docs/STATES.md`. If an existing kind fits the situation with the right copy, **do not add a kind**: use `StatePanel` with that kind in the view and skip to step 4. Say which kind you chose and why.

## 3. Add the kind (only if none fits)

1. `state-kind.ts`: add the kind to `STATE_KINDS` and give it a tone in `STATE_TONE`. Tones: `danger` for failures the person did not cause, `warning` for gates they can clear, `success` for completions, `primary` otherwise. Extend `state-kind.test.ts`.
2. `state-illustration.tsx`: add a scene function and its `case` in `Scene`. Follow the existing scenes exactly:
   - A "product snapshot": a small, word-free slice of the portal UI caught in this state, built from the file's primitives (`Card`, `Line`, `Bars`, `Toast`, `MiniButton`, `Chip`) and `lucide-react` icons.
   - **No words.** Skeleton `Line`s stand in for text. Only protocol values (such as an HTTP status) may appear, as named constants with a comment.
   - Colours only from Corbel tokens (`--cb-surface`, `--cb-surface-2`, `--cb-line`, `--cb-line-2`, `--cb-primary`, `--cb-primary-soft`, `--cb-pill`, `--cb-on-pill`, `--cb-text`) and the `tone` passed in. No hex values.
   - Logical positioning (`inset-s-*`, `inset-e-*`, `ms-*`) so the scene mirrors for Arabic.
   - Fits the 320 × 150 frame; the compact size scales it to 75%.
   - Motion only with `motion-safe:` and only for one small cue (a caret, a pulse).
3. `fixtures/states.ts`: add an English sample so `/templates/states` shows the new kind. Fixture copy is preview-only.

## 4. Use it in the view

- Add the heading and description (and any button label) to the view's `next-intl` namespace in **all** locale files in `apps/portal/src/i18n/messages/`, translated; `src/i18n/messages.test.ts` fails otherwise.
- Render `StatePanel` inside the view's existing surface. Choose `layout` (`stacked` for cards, `split` for wide panes), `size="compact"` for cards, popovers and table bodies, and `headingLevel` to fit the outline. Use `live` when the state replaces content in place, and `headingId` with `focusableHeading` when the view moves focus to it.
- Actions: `RetryButton` for retries; `m-btn m-btn-ink` for the step forward; `m-btn m-btn-primary` (red) only if it is the page's one main action; `m-btn` or `m-btn-quiet` for an alternative. At most two actions.

## 5. Verify

Run, from the repository root:

```sh
pnpm --filter @melp/portal typecheck
pnpm --filter @melp/portal lint
pnpm --filter @melp/portal test
```

Then open `/templates/states` on the dev server and check the new scene in Mono, Pastel, Ocean and Sage, light and dark, and at a narrow width. Report what you added, which kind you used or created and why, and anything you could not verify.
