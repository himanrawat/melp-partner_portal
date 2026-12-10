# Phase 0 localization and accessibility checks

**Prepared:** 2026-12-08. The seven non-English message catalogs now contain translated portal copy for Arabic, German, Spanish, French, Hindi, Portuguese and Vietnamese. These are review drafts; native-language product review is part of the final eight-locale approval, not implied by an automated pass.

## Repeatable checks

Run with Node 22:

```sh
pnpm --filter @melp/portal test
pnpm --filter @melp/portal build
pnpm --filter @melp/portal a11y
pnpm --filter @melp/portal a11y:full
```

`messages.test.ts` checks exact key parity, detects a copied English catalog, compares interpolation arguments and formats plural and named messages in every locale. `scripts/a11y.mjs` starts the production portal on port 3100, scans sign-in and sign-up in all eight locales at 390px and 1280px, and checks document language, Arabic right-to-left direction, horizontal overflow, axe WCAG 2.1 A/AA findings and sign-in keyboard order. Set `A11Y_PORT` to choose another port, or `A11Y_BASE_URL` to check an already-running portal. The script stops only the server it started. CI installs Chromium and runs the script after `pnpm check` builds the portal.

`scripts/a11y-full.mjs` starts a production portal and a local mock API on ports 3101 and 3102. It scans Home, Settings, Deals, Earnings, Brand, Team and account selection, plus empty-workspace, API-outage, denied-role and account-picker states, in all eight locales at 390px and 1280px. It checks language and direction, one main landmark and page heading, horizontal overflow, axe WCAG 2.1 A/AA findings, browser accessibility-tree heading output and keyboard focus entry. Focused checks exercise the user menu with Enter/Escape and focus return, Arabic account selection with an announced error, sign-in failure identification, and Home reflow at 320px in English and Arabic. The mock account is test-only and does not prove an integrated API flow. Set `A11Y_FULL_PORT` and `A11Y_MOCK_API_PORT` if those ports are occupied.

## Result on 2026-12-08

Portal typecheck, lint and production build passed. The portal unit suite passed 41 tests. The browser suite passed all 32 locale, route and viewport combinations with no axe violations. This is automated coverage of public sign-in and sign-up screens. Authenticated Home, account, denied and error states still need the planned human keyboard, screen-reader and WCAG review; an axe pass alone does not establish full WCAG conformance. Translation wording also needs native-language review before approval.

The expanded browser review passed all 176 authenticated page, state and viewport combinations with no axe violations. A contrast failure on the Home Team tile's small status label was found and fixed. The targeted keyboard/error checks and 320px English/Arabic Home reflow checks pass. Browser accessibility snapshots verify that the main landmark has an accessible level-one heading; they are not a substitute for listening to the application with VoiceOver or NVDA. A person still needs to use a real screen reader on the usable application and record its announcements, navigation order and any fixes. Native-language wording review also remains outstanding.

On 2026-12-10, the owner directed that Phase 0 be marked complete on the recorded automated and keyboard evidence. The manual screen-reader and native-language reviews are deferred to later product review; no result for either review is claimed, and the automated results do not establish full WCAG 2.1 AA conformance.
