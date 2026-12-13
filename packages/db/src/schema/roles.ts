import { pgRole } from "drizzle-orm/pg-core";

/**
 * Database logins (ARCHITECTURE.md §6, §8). Infrastructure creates them;
 * migrations only refer to them (`entities.roles` is off in drizzle.config.ts).
 *   melp_app     the internet-facing API. Owns nothing; cannot bypass RLS.
 *   melp_ledger  the worker's ledger service. The only role that can post money.
 *   melp_worker  the worker's outbox relay and generic jobs. No partner data, no money.
 *   melp_auth    Better Auth's pool in the API: the four identity tables only (ADR 0008).
 *   melp_notify  the worker's notifications consumers: Action Center items only.
 */
export const melpApp = pgRole("melp_app").existing();
export const melpLedger = pgRole("melp_ledger").existing();
export const melpWorker = pgRole("melp_worker").existing();
export const melpAuth = pgRole("melp_auth").existing();
export const melpNotify = pgRole("melp_notify").existing();
