# Melp Partner Portal

Workspace scaffold for the Melp App partner portal. Product scope lives in [docs/PRODUCT.md](docs/PRODUCT.md). Project references are listed in [docs/README.md](docs/README.md); the ORM and hosting decisions remain open.

## Requirements

- Node.js 22 or newer
- pnpm 11.0.9
- Docker, only if you want the local PostgreSQL and Redis services

## Start

```sh
pnpm install
pnpm dev
```

Portal: http://localhost:3000 · Admin: http://localhost:3001 · API: http://localhost:3002

Run one app with `pnpm --filter @melp/portal dev`, `pnpm --filter @melp/admin dev`, or `pnpm --filter @melp/api dev`.

For the local services, run `docker compose up -d` and copy `.env.example` to `.env` when integrations are added. The apps do not connect to these services yet.

`pnpm check` runs type checking, linting and production builds. CI runs the same command.

## Workspace

- `apps/portal`: partner-facing Next.js app
- `apps/admin`: Melp channel team Next.js app
- `apps/api`: NestJS API bootstrap
- `packages/ui`: shared styling entry point and future approved components
- `packages/contracts`: future shared API schemas
- `packages/db`: future database schema and migrations, after the ORM spike

The current routes are setup placeholders. No partner features, authorization rules, database schema or visual design have been implemented.
