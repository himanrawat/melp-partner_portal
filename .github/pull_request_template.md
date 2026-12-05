## Why

<!-- What problem does this solve? Link the PHASES.md item or issue. -->

## What changed

## How it was tested

## Checklist

- [ ] `pnpm check` passes locally
- [ ] Every new API route declares its permission and has a cross-partner denial test
- [ ] No rate, price, limit or deadline is written in code; it comes from commercial rules
- [ ] Money uses `@melp/kernel` (integer minor units, basis points, rule-supplied rounding)
- [ ] Consequential actions write an audit event
- [ ] Database changes are expand-only, or this is the contract step of an earlier expand
- [ ] User-facing text is in i18n messages; layout checked right-to-left
- [ ] Empty, error and loading states are handled
- [ ] Docs updated if a convention changed; ADR added if a decision was made
