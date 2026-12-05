# Melp Partner Portal

Monorepo for the Melp App partner portal. Product scope lives in [docs/PRODUCT.md](docs/PRODUCT.md); how it is built is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); where code goes is in [docs/CODE_STRUCTURE.md](docs/CODE_STRUCTURE.md). All project documents are listed in [docs/README.md](docs/README.md).

## Requirements

- Node.js 22 (`nvm use` reads `.nvmrc`)
- pnpm 11.0.9
- Docker, for the local PostgreSQL and Redis

## Start

```sh
nvm use
pnpm install
docker compose up -d
pnpm dev
```

Portal: http://localhost:3000 · Admin: http://localhost:3001 · API: http://localhost:3002 (health: `/health/live`, `/health/ready`)

Run one app with `pnpm --filter @melp/portal dev`, `pnpm --filter @melp/admin dev`, or `pnpm --filter @melp/api dev`.

## Checks

| Command | What it runs |
| --- | --- |
| `pnpm check` | Type checks, lint, import boundaries, unit tests, production builds. CI runs the same. |
| `pnpm test` | Unit and API tests (Vitest). |
| `pnpm boundaries` | Import rules from CODE_STRUCTURE.md, via dependency-cruiser. |
| `pnpm --filter @melp/db test:integration` | Database guarantees against real PostgreSQL (needs `docker compose up -d postgres`). CI runs it in a separate job. |

## Workspace

- `apps/portal`: partner-facing Next.js app
- `apps/admin`: Melp admin console (Next.js)
- `apps/api`: NestJS API. Has its platform layer (config, errors, validation, request IDs, health, graceful shutdown); no business modules yet.
- `packages/kernel`: money, basis points and rounding primitives
- `packages/contracts`: shared Zod schemas (error responses, health)
- `packages/db`: reference SQL and acceptance tests for tenancy, commercial rules and the ledger; the ORM is chosen in the Phase 0 spike
- `packages/ui`: shared styling entry point and future approved components

No partner features, sign-in, business schema or visual design have been built. Decisions are recorded in [docs/adr/](docs/adr/).
