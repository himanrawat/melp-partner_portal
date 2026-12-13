import "reflect-metadata";
import type { INestApplicationContext } from "@nestjs/common";
import { OUTBOX_REGISTRY } from "@melp/contracts";
import { NestFactory } from "@nestjs/core";
import { createPool } from "./platform/database/database.js";
import { LedgerPostingConsumer, assertLedgerLogin } from "./modules/ledger/ledger-posting.consumer.js";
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
  const ledgerPool = createPool({ ...config.database, url: config.ledgerDatabaseUrl }, "melp-ledger");
  let app: INestApplicationContext;
  try {
    await assertLedgerLogin(ledgerPool);
    app = await NestFactory.createApplicationContext(
      WorkerModule.forRoot(config, [new LedgerPostingConsumer(ledgerPool, OUTBOX_REGISTRY)], [ledgerPool]),
      { logger: createLogger(config) },
    );
  } catch (error) {
    await ledgerPool.end();
    throw error;
  }

  // Hard exit deadline: a hung handler must not keep the process alive.
  installShutdownDeadline(app, config.shutdownTimeoutMs);
}

void bootstrap();
