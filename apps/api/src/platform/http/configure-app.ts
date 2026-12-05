import type { INestApplication } from "@nestjs/common";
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
  app.useGlobalFilters(new ErrorFilter({ logStacks: config.env === "development" }));
  app.enableShutdownHooks();
  return app;
}
