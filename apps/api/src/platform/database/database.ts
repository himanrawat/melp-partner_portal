import { AsyncLocalStorage } from "node:async_hooks";
import { Inject, Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { schema } from "@melp/db";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { APP_CONFIG, type AppConfig } from "../config/config.js";
import {
  assertBaselineSafety,
  inspectLogin,
  LEDGER_TABLES,
  missingTable,
  UnsafeDatabaseLoginError,
} from "./login-inspection.js";
import { assertTenantContext, assertUserId, type TenantContext } from "./tenant-context.js";

export type Orm = NodePgDatabase<typeof schema>;
/** The transaction handle a use case receives: run every query through it. */
export type Tx = Parameters<Parameters<Orm["transaction"]>[0]>[0];

/** Injection token for the API's pg.Pool (melp_app). Tests may override it. */
export const PG_POOL = Symbol("PG_POOL");

/** Builds a service's pool (the API's by default). Exported so tests and the worker create one the same way. */
export function createPool(config: AppConfig["database"], applicationName = "melp-api"): pg.Pool {
  return new pg.Pool({
    connectionString: config.url,
    max: config.poolMax,
    connectionTimeoutMillis: config.connectTimeoutMs,
    statement_timeout: config.statementTimeoutMs,
    application_name: applicationName,
  });
}

/** A withTenant() call inside another: it would take a second connection outside the transaction. */
export class NestedTransactionError extends Error {
  constructor() {
    super("withTenant() was called inside another withTenant(); use the outer `tx` instead");
    this.name = "NestedTransactionError";
  }
}

export { UnsafeDatabaseLoginError };

const API_LOGIN_REQUIREMENT =
  "The API's login must read partner data only through row-level security and must not be able to change the ledger (locally: melp_app).";

/**
 * Runs `text` with a client-side read timeout as well as the outer timer:
 * on timeout pg reports an error, and pg-pool destroys that client instead of
 * returning a busy one to the pool. The outer race covers waiting to acquire.
 */
export async function probe(pool: pg.Pool, text: string, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  // query_timeout exists at runtime (pg/lib/client.js) but not in pg's QueryConfig type.
  const config = { text, query_timeout: timeoutMs } as pg.QueryConfig & { query_timeout: number };
  const query = pool.query(config).then(
    () => true,
    () => false,
  );
  try {
    return await Promise.race([query, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The API's only way into PostgreSQL (ARCHITECTURE.md §5, CODE_STRUCTURE.md §7).
 *
 * - withTenant(): every partner-scoped read and write runs here, in one
 *   transaction with the tenant context set transaction-locally, so
 *   row-level security filters every row.
 * - On startup it refuses a login that could bypass row-level security.
 * - On shutdown it closes the pool after in-flight requests finish.
 */
@Injectable()
export class Database implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(Database.name);
  private readonly orm: Orm;
  private readonly inTransaction = new AsyncLocalStorage<true>();

  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {
    this.orm = drizzle(pool, { schema });
    // An idle client can lose its connection (failover, network). Without a
    // listener, pg emits 'error' on the pool and the process crashes.
    pool.on("error", (error) => {
      this.logger.error({ msg: "Idle database client error", errorType: error.name });
    });
  }

  /**
   * Refuses to start unless the login can only read partner data through
   * row-level security and cannot change the ledger. Checks capabilities, not
   * the login's name, so a stray GRANT is caught too.
   */
  async onModuleInit(): Promise<void> {
    const missing = await missingTable(this.pool, LEDGER_TABLES);
    if (missing) {
      throw new UnsafeDatabaseLoginError(
        "unknown",
        `cannot be checked: the database is not migrated (missing ${missing})`,
        API_LOGIN_REQUIREMENT,
      );
    }
    assertBaselineSafety(await inspectLogin(this.pool), API_LOGIN_REQUIREMENT);
  }

  /**
   * Runs fn in one transaction scoped to the tenant. Commits when fn
   * resolves; rolls back when it throws.
   *
   * Contract: send every query through `tx` and await it inside fn. Never
   * return or store `tx`, or a query you have not executed: it would run after
   * the transaction ends, on a connection already released. Do not call
   * withTenant() inside fn: it throws NestedTransactionError.
   */
  withTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    assertTenantContext(ctx);
    return this.run(ctx.organizationId, ctx.userId, ctx.actorKind, fn);
  }

  /**
   * Like withTenant, but for a signed-in user before any organization is
   * chosen (GET /me, choosing the active organization). app.org_id is empty,
   * so tenant-owned rows stay hidden; the identity policies show only this
   * user's own profile, sessions, memberships and member organizations.
   * Same contract as withTenant.
   */
  withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    assertUserId(userId);
    return this.run("", userId, "partner_member", fn);
  }

  /**
   * A person's own self sign-up (POST /sign-up, ADR 0010): the policies let
   * this transaction create one organization and the person's own pending
   * membership, and read nothing else. Same contract as withTenant.
   */
  withSignup<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    assertUserId(userId);
    return this.run("", userId, "partner_signup", fn);
  }

  /**
   * A partner admin's own onboarding (ADR 0011), pending or approved: the
   * policies let this transaction edit the organization's application while
   * it is a draft, and nothing else. The caller has checked that the person
   * is that organization's admin. Same contract as withTenant.
   */
  withApplicant<T>(organizationId: string, userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    assertTenantContext({ organizationId, userId, actorKind: "partner_applicant" });
    return this.run(organizationId, userId, "partner_applicant", fn);
  }

  /**
   * Melp staff (the staff API, ADR 0010): the policies let this transaction
   * read and change any organization and membership. Only the staff guard's
   * routes may call it. Same contract as withTenant.
   */
  withStaff<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.run("", "", "melp_staff", fn);
  }

  private run<T>(orgId: string, userId: string, actorKind: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    if (this.inTransaction.getStore()) throw new NestedTransactionError();
    return this.inTransaction.run(true, () =>
      this.orm.transaction(async (tx) => {
        await tx.execute(sql`
        SELECT set_config('app.org_id', ${orgId}, true),
               set_config('app.user_id', ${userId}, true),
               set_config('app.actor_kind', ${actorKind}, true)`);
        return fn(tx);
      }),
    );
  }

  /** Readiness probe: can this instance run a query right now? */
  ping(timeoutMs: number): Promise<boolean> {
    return probe(this.pool, "SELECT 1", timeoutMs);
  }

  async onApplicationShutdown(): Promise<void> {
    // Runs after the HTTP server stopped accepting and finished in-flight requests.
    await this.pool.end();
  }
}

/** Provides the pool from validated config. */
export const poolProvider = {
  provide: PG_POOL,
  inject: [APP_CONFIG],
  useFactory: (config: AppConfig) => createPool(config.database),
};
