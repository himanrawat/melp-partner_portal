import { AsyncLocalStorage } from "node:async_hooks";
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import { schema } from "@melp/db";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { APP_CONFIG, type AppConfig } from "../config/config.js";
import { assertTenantContext, type TenantContext } from "./tenant-context.js";

export type Orm = NodePgDatabase<typeof schema>;
/** The transaction handle a use case receives: run every query through it. */
export type Tx = Parameters<Parameters<Orm["transaction"]>[0]>[0];

/** Injection token for the API's pg.Pool (melp_app). Tests may override it. */
export const PG_POOL = Symbol("PG_POOL");

/** Builds the API's pool. Exported so tests can create one the same way. */
export function createPool(config: AppConfig["database"]): pg.Pool {
  return new pg.Pool({
    connectionString: config.url,
    max: config.poolMax,
    connectionTimeoutMillis: config.connectTimeoutMs,
    statement_timeout: config.statementTimeoutMs,
    application_name: "melp-api",
  });
}

export class UnsafeDatabaseLoginError extends Error {
  constructor(login: string, reason: string) {
    super(
      `Refusing to start: database login "${login}" ${reason}. The API's login must read partner data ` +
        "only through row-level security and must not be able to change the ledger (locally: melp_app).",
    );
    this.name = "UnsafeDatabaseLoginError";
  }
}

/** A withTenant() call inside another: it would take a second connection outside the transaction. */
export class NestedTransactionError extends Error {
  constructor() {
    super("withTenant() was called inside another withTenant(); use the outer `tx` instead");
    this.name = "NestedTransactionError";
  }
}

/** Ledger tables only melp_ledger (the worker) may change (ARCHITECTURE.md §8). */
const LEDGER_TABLES = ["public.posting", "public.journal_entry", "public.ledger_account"];

/**
 * SQL that is true when role `$role` can change any ledger table: table-level
 * INSERT/UPDATE/DELETE/TRUNCATE (including privileges inherited through
 * memberships), or column-level INSERT/UPDATE, which the table check misses.
 */
const canWriteLedger = (roleExpr: string) => `EXISTS (
  SELECT 1 FROM unnest($1::text[]) AS t(name)
  WHERE has_table_privilege(${roleExpr}, t.name, 'INSERT, UPDATE, DELETE, TRUNCATE')
     OR has_any_column_privilege(${roleExpr}, t.name, 'INSERT, UPDATE'))`;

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
    const missing = await this.pool.query<{ name: string }>(
      "SELECT t.name FROM unnest($1::text[]) AS t(name) WHERE to_regclass(t.name) IS NULL",
      [LEDGER_TABLES],
    );
    if (missing.rows.length > 0) {
      throw new UnsafeDatabaseLoginError("unknown", `cannot be checked: the database is not migrated (missing ${missing.rows[0]!.name})`);
    }

    const self = await this.pool.query<{
      login: string;
      sessionLogin: string;
      superuser: boolean;
      bypassrls: boolean;
      ownedTables: number;
      canWriteLedger: boolean;
    }>(
      `SELECT current_user AS login, session_user AS "sessionLogin",
              r.rolsuper AS superuser, r.rolbypassrls AS bypassrls,
              (SELECT count(*)::int FROM pg_tables WHERE tableowner = current_user) AS "ownedTables",
              ${canWriteLedger("current_user")} AS "canWriteLedger"
         FROM pg_roles r WHERE r.rolname = current_user`,
      [LEDGER_TABLES],
    );
    const role = self.rows[0];
    if (!role) throw new UnsafeDatabaseLoginError("unknown", "could not be inspected");
    // An equality check only: it catches a session running as another role.
    if (role.login !== role.sessionLogin) {
      throw new UnsafeDatabaseLoginError(role.sessionLogin, `is running as another role (${role.login})`);
    }
    if (role.superuser) throw new UnsafeDatabaseLoginError(role.login, "is a superuser and bypasses row-level security");
    if (role.bypassrls) throw new UnsafeDatabaseLoginError(role.login, "has BYPASSRLS");
    if (role.ownedTables > 0) {
      throw new UnsafeDatabaseLoginError(role.login, "owns tables, and owners can bypass row-level security");
    }
    if (role.canWriteLedger) throw new UnsafeDatabaseLoginError(role.login, "can change ledger tables");

    // Any role it belongs to, directly or indirectly, even without inheriting
    // its privileges: membership can allow SET ROLE.
    const unsafeMembership = await this.pool.query<{ role: string }>(
      `SELECT r.rolname AS role
         FROM pg_roles r
        WHERE r.rolname <> session_user
          AND pg_has_role(session_user, r.oid, 'MEMBER')
          AND (r.rolsuper OR r.rolbypassrls
               OR EXISTS (SELECT 1 FROM pg_tables t WHERE t.tableowner = r.rolname)
               OR ${canWriteLedger("r.oid")})
        LIMIT 1`,
      [LEDGER_TABLES],
    );
    if (unsafeMembership.rows[0]) {
      throw new UnsafeDatabaseLoginError(role.login, `belongs to role "${unsafeMembership.rows[0].role}", which is unsafe for the API`);
    }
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
    if (this.inTransaction.getStore()) throw new NestedTransactionError();
    assertTenantContext(ctx);
    return this.inTransaction.run(true, () => this.orm.transaction(async (tx) => {
      await tx.execute(sql`
        SELECT set_config('app.org_id', ${ctx.organizationId}, true),
               set_config('app.user_id', ${ctx.userId}, true),
               set_config('app.actor_kind', ${ctx.actorKind}, true)`);
      return fn(tx);
    }));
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
