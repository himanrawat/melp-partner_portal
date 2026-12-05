import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { createLogger } from "./platform/observability/logger.js";
import { loadWorkerConfig } from "./platform/worker/worker-config.js";
import { WorkerModule } from "./platform/worker/worker.module.js";
import { installShutdownDeadline } from "./platform/worker/worker-shutdown.js";

/**
 * The worker process (ADR 0006): same codebase as the API, no public HTTP.
 * Runs the outbox relay, repair and consumers as melp_worker.
 */
async function bootstrap(): Promise<void> {
  // Fails fast, before anything starts, if the environment is invalid.
  const config = loadWorkerConfig(process.env);
  const app = await NestFactory.createApplicationContext(WorkerModule.forRoot(config), {
    logger: createLogger(config),
  });

  // Hard exit deadline: a hung handler must not keep the process alive.
  installShutdownDeadline(app, config.shutdownTimeoutMs);
}

void bootstrap();
