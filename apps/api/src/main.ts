import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { loadConfig } from "./platform/config/config.js";
import { configureApp } from "./platform/http/configure-app.js";
import { createLogger } from "./platform/observability/logger.js";

async function bootstrap(): Promise<void> {
  // Fails fast, before anything starts, if the environment is invalid.
  const config = loadConfig(process.env);
  const app = await NestFactory.create(AppModule, { logger: createLogger(config) });
  configureApp(app);
  await app.listen(config.port);
}

void bootstrap();
