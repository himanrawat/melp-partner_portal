import { Inject, Injectable, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import { OUTBOX_REGISTRY, type OutboxRegistry } from "@melp/contracts";
import type pg from "pg";
import { createPool } from "../database/database.js";
import { blockVerifier, ConsumerHost, OUTBOX_CONSUMERS, type OutboxConsumer } from "../outbox/consumer-host.js";
import { OUTBOX_REGISTRY_TOKEN } from "../outbox/outbox-writer.js";
import { OutboxQueues } from "../outbox/outbox-queues.js";
import { OutboxRelay } from "../outbox/relay.js";
import { OutboxRepair } from "../outbox/repair.js";
import { WorkerSignals } from "../outbox/signals.js";
import { createConsumerConnection, createProducerConnection } from "../queue/redis.js";
import { WORKER_CONFIG, type WorkerConfig } from "./worker-config.js";
import { WorkerRuntime } from "./worker-runtime.js";

/** The consumers' own database pools (melp_ledger, melp_notify), closed on shutdown. */
const CONSUMER_POOLS = Symbol("CONSUMER_POOLS");

/** Builds every part from config; runs start() after Nest has wired the module. */
@Injectable()
export class WorkerLifecycle implements OnApplicationBootstrap, OnApplicationShutdown {
  readonly runtime: WorkerRuntime;

  constructor(
    @Inject(WORKER_CONFIG) config: WorkerConfig,
    @Inject(OUTBOX_REGISTRY_TOKEN) registry: OutboxRegistry,
    @Inject(OUTBOX_CONSUMERS) consumers: readonly OutboxConsumer[],
    @Inject(CONSUMER_POOLS) private readonly consumerPools: readonly pg.Pool[],
  ) {
    const pool = createPool(config.database, "melp-worker");
    const producer = createProducerConnection(config.redis.url, config.relay.enqueueTimeoutMs);
    // Errors surface through the calls; without a listener ioredis only logs them.
    producer.on("error", () => undefined);
    const queues = new OutboxQueues(producer, config.redis.prefix, config.consumers);
    const signals = new WorkerSignals(pool, queues, registry, config.relay.enqueueTimeoutMs);
    this.runtime = new WorkerRuntime({
      config,
      pool,
      producer,
      queues,
      signals,
      relay: new OutboxRelay(pool, queues, registry, config.relay, config.repair.afterMs, signals),
      repair: new OutboxRepair(pool, queues, registry, config.repair, config.relay.enqueueTimeoutMs, signals),
      consumers: new ConsumerHost(
        consumers,
        registry,
        () => createConsumerConnection(config.redis.url),
        {
          prefix: config.redis.prefix,
          concurrency: config.consumers.concurrency,
        },
        blockVerifier(pool),
      ),
    });
  }

  onApplicationBootstrap(): Promise<void> {
    return this.runtime.start();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.runtime.stop();
    await Promise.all(this.consumerPools.map((pool) => pool.end()));
  }
}

/**
 * The worker process's root module (apps/api/src/worker.ts). Shares the API's
 * code but none of its HTTP: relay, repair, consumers and an internal health
 * endpoint. Business modules add their consumers to OUTBOX_CONSUMERS (4b).
 */
@Module({})
export class WorkerModule {
  static forRoot(
    config: WorkerConfig,
    consumers: readonly OutboxConsumer[] = [],
    consumerPools: readonly pg.Pool[] = [],
  ) {
    return {
      module: WorkerModule,
      providers: [
        { provide: WORKER_CONFIG, useValue: config },
        { provide: OUTBOX_REGISTRY_TOKEN, useValue: OUTBOX_REGISTRY },
        { provide: OUTBOX_CONSUMERS, useValue: consumers },
        { provide: CONSUMER_POOLS, useValue: consumerPools },
        WorkerLifecycle,
      ],
    };
  }
}
