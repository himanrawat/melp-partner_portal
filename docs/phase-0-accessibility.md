# Phase 0 localization and accessibility checks

**Prepared:** 2026-12-08. The seven non-English message catalogs now contain translated portal copy for Arabic, German, Spanish, French, Hindi, Portuguese and Vietnamese. These are review drafts; native-language product review is part of the final eight-locale approval, not implied by an automated pass.

## Repeatable checks

Run with Node 22:

```sh
pnpm --filter @melp/portal test
pnpm --filter @melp/portal build
pnpm --filter @melp/portal a11y
```

`messages.test.ts` checks exact key parity, detects a copied English catalog, compares interpolation arguments and formats plural and named messages in every locale. `scripts/a11y.mjs` starts the production portal on port 3100, scans sign-in and sign-up in all eight locales at 390px and 1280px, and checks document language, Arabic right-to-left direction, horizontal overflow, axe WCAG 2.1 A/AA findings and sign-in keyboard order. Set `A11Y_PORT` to choose another port, or `A11Y_BASE_URL` to check an already-running portal. The script stops only the server it started. CI installs Chromium and runs the script after `pnpm check` builds the portal.

## Result on 2026-12-08

Portal typecheck, lint and production build passed. The portal unit suite passed 41 tests. The browser suite passed all 32 locale, route and viewport combinations with no axe violations. This is automated coverage of public sign-in and sign-up screens. Authenticated Home, account, denied and error states still need the planned human keyboard, screen-reader and WCAG review; an axe pass alone does not establish full WCAG conformance. Translation wording also needs native-language review before approval.
