import "reflect-metadata";
import type { INestApplicationContext } from "@nestjs/common";
import { OUTBOX_REGISTRY } from "@melp/contracts";
import { NestFactory } from "@nestjs/core";
import { createPool } from "./platform/database/database.js";
import { LedgerPostingConsumer, assertLedgerLogin } from "./modules/ledger/ledger-posting.consumer.js";
import { assertNotifyLogin, notificationConsumers } from "./modules/notifications/notification-consumers.js";
import { createLogger } from "./platform/observability/logger.js";
import { loadWorkerConfig } from "./platform/worker/worker-config.js";
import { WorkerModule } from "./platform/worker/worker.module.js";
import { installShutdownDeadline } from "./platform/worker/worker-shutdown.js";

/**
 * The worker process (ADR 0006): same codebase as the API, no public HTTP.
 * Runs the outbox relay and repair as melp_worker; each consumer area under
 * its own login (melp_ledger, melp_notify).
 */
async function bootstrap(): Promise<void> {
  // Fails fast, before anything starts, if the environment is invalid.
  const config = loadWorkerConfig(process.env);
  const ledgerPool = createPool({ ...config.database, url: config.ledgerDatabaseUrl }, "melp-ledger");
  const notifyPool = createPool({ ...config.database, url: config.notifyDatabaseUrl }, "melp-notify");
  const pools = [ledgerPool, notifyPool];
  let app: INestApplicationContext;
  try {
    await assertLedgerLogin(ledgerPool);
    await assertNotifyLogin(notifyPool);
    const consumers = [
      new LedgerPostingConsumer(ledgerPool, OUTBOX_REGISTRY),
      ...notificationConsumers(notifyPool, OUTBOX_REGISTRY),
    ];
    app = await NestFactory.createApplicationContext(WorkerModule.forRoot(config, consumers, pools), {
      logger: createLogger(config),
    });
  } catch (error) {
    await Promise.all(pools.map((pool) => pool.end()));
    throw error;
  }

  // Hard exit deadline: a hung handler must not keep the process alive.
  installShutdownDeadline(app, config.shutdownTimeoutMs);
}

void bootstrap();
