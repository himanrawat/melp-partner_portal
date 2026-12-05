# 0003. ES modules and compiled shared packages

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Engineering owner

## Context

NestJS 12 is published as ES modules only (`"type": "module"`). The scaffold compiled the API to CommonJS, which worked only through Node's `require(esm)` support. The API runs on plain Node, so it cannot import TypeScript source from shared packages; the Next.js apps can.

Separately, NestJS dependency injection needs TypeScript's decorator metadata. `tsx` and Vitest's default transformer (esbuild) do not emit it.

## Decision

- The API, `kernel`, `contracts` and `db` are ES modules (`"type": "module"`, `NodeNext`), with `.js` extensions in relative imports.
- `kernel` and `contracts` are **compiled packages**: they build to `dist/` and export it. Turborepo builds dependencies first (`dependsOn: ["^build"]`) for dev, typecheck, lint and test.
- The API runs in development with SWC (`@swc-node/register`) and is tested with Vitest plus `unplugin-swc`, both of which emit decorator metadata. Production uses `tsc` output.
- The repository pins Node 22 (`.nvmrc`), matching CI. dependency-cruiser does not support odd-numbered Node releases such as 25.

## Consequences

- After changing `kernel` or `contracts`, `turbo dev` rebuilds them before starting the apps; a long-running dev server needs a restart to pick up changes.
- Relative imports in these packages must end in `.js`.
