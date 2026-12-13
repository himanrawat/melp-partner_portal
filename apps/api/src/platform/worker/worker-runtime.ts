import type { Server } from "node:http";
import { Logger } from "@nestjs/common";
import type { Redis } from "ioredis";
import type pg from "pg";
import { probe } from "../database/database.js";
import type { ConsumerHost } from "../outbox/consumer-host.js";
import type { OutboxQueues } from "../outbox/outbox-queues.js";
import { errorType, type OutboxRelay } from "../outbox/relay.js";
import type { OutboxRepair } from "../outbox/repair.js";
import type { WorkerSignals } from "../outbox/signals.js";
import { evictionPolicy, pingRedis, waitForReady } from "../queue/redis.js";
import type { WorkerConfig } from "./worker-config.js";
import { createWorkerHealthServer } from "./worker-health.js";
import { assertWorkerLogin } from "./worker-login.js";

/** A readiness probe must answer fast. */
const PROBE_TIMEOUT_MS = 2_000;

interface Loop {
  stopped: boolean;
  timer: NodeJS.Timeout | undefined;
  current: Promise<void> | undefined;
}

export interface WorkerParts {
  config: WorkerConfig;
  pool: pg.Pool;
  producer: Redis;
  queues: OutboxQueues;
  relay: OutboxRelay;
  repair: OutboxRepair;
  signals: WorkerSignals;
  consumers: ConsumerHost;
}

/**
 * Starts and stops the worker's parts in order (ADR 0006).
 * Start: check the login and the consumers, then run the relay and repair
 * loops, the consumers and the internal health server.
 * Stop: report not ready, stop claiming, finish the current batch, stop
 * repair, wait for active jobs, then close Redis and the pool. worker.ts
 * enforces the hard exit deadline around this.
 */
export class WorkerRuntime {
  private readonly logger = new Logger(WorkerRuntime.name);
  private readonly loops: Loop[] = [];
  private server: Server | undefined;
  private draining = false;

  constructor(private readonly parts: WorkerParts) {}

  async start(): Promise<void> {
    const { config, pool, producer, relay, repair, signals, consumers } = this.parts;
    await assertWorkerLogin(pool);
    consumers.assertComplete();
    await this.checkRedisPolicy(producer);

    signals.relayHeartbeat = Date.now();
    signals.repairHeartbeat = Date.now();
    this.loops.push(
      this.loop(
        "relay",
        config.relay.pollIntervalMs,
        () => relay.runOnce(),
        () => (signals.relayHeartbeat = Date.now()),
      ),
      this.loop(
        "repair",
        config.repair.intervalMs,
        () => repair.runOnce(),
        () => (signals.repairHeartbeat = Date.now()),
      ),
    );
    consumers.start();
    this.server = createWorkerHealthServer({
      live: () => this.live(),
      ready: () => this.ready(),
      progress: () => signals.progress(),
    });
    await new Promise<void>((resolve) => this.server!.listen(config.health.port, config.health.host, resolve));
    this.logger.log({ msg: "worker started", healthPort: this.healthPort });
  }

  get healthPort(): number | undefined {
    const address = this.server?.address();
    return typeof address === "object" && address ? address.port : undefined;
  }

  /** The relay loop finished an iteration recently; one iteration is bounded by the lease. */
  live(): boolean {
    const age = this.parts.signals.heartbeatAge("relay");
    const limit = this.parts.config.relay.leaseMs + 3 * this.parts.config.relay.pollIntervalMs;
    return age !== null && age <= limit;
  }

  async ready(): Promise<{ ok: boolean; checks: Record<string, "ok" | "unavailable"> }> {
    if (this.draining) return { ok: false, checks: { shutdown: "unavailable" } };
    const [database, redis] = await Promise.all([
      probe(this.parts.pool, "SELECT 1", PROBE_TIMEOUT_MS),
      pingRedis(this.parts.producer, PROBE_TIMEOUT_MS),
    ]);
    const checks = { database: database ? "ok" : "unavailable", redis: redis ? "ok" : "unavailable" } as const;
    return { ok: database && redis, checks };
  }

  async stop(): Promise<void> {
    this.draining = true;
    // Stop claiming and repairing; let the current iteration write its outcomes.
    for (const loop of this.loops) {
      loop.stopped = true;
      clearTimeout(loop.timer);
    }
    await Promise.allSettled(this.loops.map((l) => l.current));
    await this.parts.consumers.close();
    await this.parts.queues.close();
    await this.parts.producer.quit().catch(() => this.parts.producer.disconnect());
    await this.parts.pool.end();
    await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
    this.logger.log({ msg: "worker stopped" });
  }

  /** Runs fn, then waits intervalMs, until stopped. An error is logged by type and the loop continues. */
  private loop(name: string, intervalMs: number, fn: () => Promise<unknown>, beat: () => void): Loop {
    const loop: Loop = { stopped: false, timer: undefined, current: undefined };
    const tick = () => {
      if (loop.stopped) return;
      loop.current = fn()
        .then(
          () => undefined,
          (error: unknown) => this.logger.error({ msg: `${name} iteration failed`, errorType: errorType(error) }),
        )
        .finally(() => {
          beat();
          if (!loop.stopped) loop.timer = setTimeout(tick, intervalMs);
        });
    };
    tick();
    return loop;
  }

  /** Redis is not the record (repair recovers lost jobs), so a wrong policy warns instead of failing. */
  private async checkRedisPolicy(producer: Redis): Promise<void> {
    // The worker starts without Redis (the relay claims nothing until it is back).
    if (!(await waitForReady(producer, this.parts.config.relay.enqueueTimeoutMs))) {
      this.logger.warn({ msg: "Redis is not reachable yet; the relay waits for it" });
      return;
    }
    try {
      const policy = await evictionPolicy(producer);
      if (policy !== "noeviction") {
        this.logger.warn({
          msg: "Redis maxmemory-policy should be noeviction for BullMQ",
          policy: policy ?? "unknown",
        });
      }
    } catch (error) {
      this.logger.warn({ msg: "could not read the Redis eviction policy", errorType: errorType(error) });
    }
  }
}
