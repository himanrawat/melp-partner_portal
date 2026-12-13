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

Portal: http://localhost:3000 · API: http://localhost:3002 (health: `/health/live`, `/health/ready`)

Run one app with `pnpm --filter @melp/portal dev` or `pnpm --filter @melp/api dev`.

The portal has 8 locales under `/{locale}/…` (`/` redirects to `/en`). Sign up at http://localhost:3000/en/sign-up; a new account has no workspace until it is given one (locally: `pnpm --filter @melp/db add-dev-member <email> "<org name>" [role]`). The portal reads `apps/portal/.env` (see `apps/portal/.env.example`); its defaults match the local API.

The worker (outbox relay, repair, consumers) is a separate process from the same code: `pnpm --filter @melp/api dev:worker` (built: `start:worker`). It logs in as `melp_worker` through `WORKER_DATABASE_URL`, uses `melp_ledger` through `LEDGER_DATABASE_URL` for journal posting, and needs `REDIS_URL` (see `.env.example`). Its internal health endpoint is on port 3003 (`/health/live`, `/health/ready`, `/health/progress`, `/metrics`); never expose it publicly.

## Checks

| Command                                    | What it runs                                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `pnpm check`                               | Type checks, lint, import boundaries, unit tests, production builds. CI runs the same.                             |
| `pnpm test`                                | Unit and API tests (Vitest).                                                                                       |
| `pnpm boundaries`                          | Import rules from CODE_STRUCTURE.md, via dependency-cruiser.                                                       |
| `pnpm --filter @melp/db test:integration`  | Database guarantees against real PostgreSQL (needs `docker compose up -d postgres`). CI runs it in a separate job. |
| `pnpm --filter @melp/api test:integration` | API database platform against real PostgreSQL (build first: `pnpm turbo run build --filter=@melp/api^...`).        |

## Database migrations

Sign-in is email and password ([ADR 0008](docs/adr/0008-phase-0-email-password-login.md)): sign up at `POST /api/auth/sign-up/email`, then add yourself to a partner organization locally with `pnpm --filter @melp/db add-dev-member <email> "<organization name>" [role]`. The API needs `AUTH_DATABASE_URL` and `BETTER_AUTH_SECRET` (see `.env.example`).

Migrations live in `packages/db/migrations`. Generate them from the schema with `pnpm --filter @melp/db generate`; write SQL Drizzle cannot express with `pnpm --filter @melp/db generate:custom`; apply them with `pnpm --filter @melp/db migrate` (needs `DATABASE_MIGRATION_URL`, the schema owner's URL).

A fresh local volume gets the three non-owner logins, `melp_app` (API), `melp_ledger` (ledger posting) and `melp_worker` (outbox relay), from `docker/postgres/init/01-roles.sql`. An older local volume may lack some: run the script once; it creates only the missing logins (`docker compose exec -T postgres psql -U melp -d melp_partner_portal < docker/postgres/init/01-roles.sql`). `docker compose down -v` also works, but it is a deliberate reset that deletes all local PostgreSQL **and Redis** data. Production infrastructure must provision both roles, with separate owner and application credentials, before migrating. `MIGRATION_LOCK_TIMEOUT` (default `5min`) bounds how long a deploy waits for another deploy's migration lock.

Treat deployed migration SQL and journal entries as immutable. Add a new migration for changes to policies, CHECKs, FORCE RLS, exclusion constraints, functions, triggers, or grants. After changing `packages/db/src/schema`, generate and review the SQL against the hand-written objects.

## Admin

Melp's admin app is a separate, existing application outside this repository ([ADR 0007](docs/adr/0007-admin-app-is-external.md)). It calls this API over HTTPS, like any other client, and is used to check that the API and the partner portal behave correctly. Nothing here depends on it.

## Workspace

- `apps/portal`: partner-facing Next.js app
- `apps/api`: NestJS API. Has its platform layer (config, errors, validation, request IDs, health, graceful shutdown, database access through `Database.withTenant()`, outbox events through `OutboxWriter`); no business modules yet. It refuses to start with a database login that can bypass row-level security.
- `packages/kernel`: money, basis points and rounding primitives
- `packages/contracts`: shared Zod schemas (error responses, health)
- `packages/db`: Drizzle schema (one file per owning module), migrations, `migrate` command, and the database acceptance tests ([ADR 0005](docs/adr/0005-orm-drizzle.md))
- `packages/ui`: shared styling entry point and future approved components

No partner features, sign-in, business schema or visual design have been built. Decisions are recorded in [docs/adr/](docs/adr/).
