# Reference SQL: the database guarantees the design depends on

These files are **ORM-independent acceptance criteria**, not the production
migrations. They state, in plain PostgreSQL, the guarantees from
[ARCHITECTURE.md](../../../docs/ARCHITECTURE.md) that must hold whatever ORM
the Phase 0 spike chooses:

| File | Guarantees | Architecture |
| --- | --- | --- |
| `001_roles_and_tenancy.sql` | Non-owner logins (`melp_app` for the API, `melp_ledger` for ledger posting); row-level security keyed on a per-transaction setting, including on organizations | §5, §6 |
| `002_commercial_rules.sql` | Versions start as drafts, follow only allowed transitions, cannot overlap, be backdated (approval time set by the database), be approved by their author, or change after submission | §7.2–7.3 |
| `003_ledger.sql` | Only `melp_ledger` can post; journals (including empty ones) must balance per currency at commit, safe against temp-table tricks; postings match their account's currency; one journal per source event; posted rows cannot change; partners see only their own postings and journals | §8 |

`test/*.test.ts` proves each guarantee against a real PostgreSQL, connected
as the application role. The ORM spike passes when the chosen ORM's schema
and migrations pass the same tests.

Run them with the local database up (`docker compose up -d postgres`):

```sh
pnpm --filter @melp/db test:integration
```
