import { Global, Inject, Injectable, Module, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import type pg from "pg";
import { APP_CONFIG, type AppConfig } from "../config/config.js";
import { createPool } from "../database/database.js";
import { AUTH, AUTH_POOL, createAuth } from "./auth.js";
import { AuthAccounts } from "./auth-accounts.js";
import { assertAuthLogin } from "./auth-login.js";
import { SessionGuard } from "./session.guard.js";

/** Checks melp_auth at startup and closes its pool after in-flight requests finish. */
@Injectable()
export class AuthPoolLifecycle implements OnModuleInit, OnApplicationShutdown {
  constructor(@Inject(AUTH_POOL) private readonly pool: pg.Pool) {}

  onModuleInit(): Promise<void> {
    return assertAuthLogin(this.pool);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Sign-in (ADR 0008). Better Auth's HTTP routes are mounted by configureApp;
 * SessionGuard protects every other route.
 */
@Global()
@Module({
  providers: [
    {
      provide: AUTH_POOL,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        createPool(
          { ...config.database, url: config.auth.databaseUrl, poolMax: Math.min(config.database.poolMax, 5) },
          "melp-auth",
        ),
    },
    {
      provide: AUTH,
      inject: [APP_CONFIG, AUTH_POOL],
      useFactory: createAuth,
    },
    AuthPoolLifecycle,
    AuthAccounts,
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [AUTH, AuthAccounts],
})
export class AuthModule {}
