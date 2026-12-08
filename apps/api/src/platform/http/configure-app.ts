import type { INestApplication } from "@nestjs/common";
import { toNodeHandler } from "better-auth/node";
import { AUTH, AUTH_BASE_PATH, type Auth } from "../auth/auth.js";
import { APP_CONFIG, type AppConfig } from "../config/config.js";
import { ErrorFilter } from "../errors/error.filter.js";
import { accessLogMiddleware } from "../observability/access-log.middleware.js";
import { requestContextMiddleware } from "../observability/request-context.js";

/**
 * HTTP setup shared by main.ts and the tests, so tests exercise the same
 * middleware, error handling and shutdown behaviour as production.
 */
export function configureApp(app: INestApplication): INestApplication {
  const config = app.get<AppConfig>(APP_CONFIG);
  app.use(requestContextMiddleware);
  app.use(accessLogMiddleware);
  // The portal calls the API from another origin, with the session cookie.
  // Registered before the auth handler so it also answers auth preflights.
  app.enableCors({ origin: config.auth.portalOrigin, credentials: true });
  // Better Auth reads the raw request body, so its routes are mounted here,
  // before Nest installs its JSON parser during init (ADR 0008).
  const auth = app.get<Auth>(AUTH);
  app.getHttpAdapter().getInstance().all(`${AUTH_BASE_PATH}/*splat`, toNodeHandler(auth));
  app.useGlobalFilters(new ErrorFilter({ logStacks: config.env === "development" }));
  app.enableShutdownHooks();
  return app;
}
