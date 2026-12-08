import { Redis } from "ioredis";

/**
 * Redis connections for BullMQ (ADR 0006). Redis is disposable: PostgreSQL is
 * the record and repair recovers lost jobs, so a producer never waits for Redis.
 */

/**
 * The relay's and repair's connection: fails fast. With the offline queue off,
 * a command while Redis is unreachable is rejected at once; commandTimeout
 * rejects a command Redis accepted but never answers (a hung server keeps the
 * connection "ready", so a readiness check alone cannot detect it).
 */
export function createProducerConnection(url: string, commandTimeoutMs: number): Redis {
  return new Redis(url, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: Math.min(commandTimeoutMs, 10_000),
    commandTimeout: commandTimeoutMs,
    connectionName: "melp-worker-producer",
  });
}

/** A BullMQ Worker's connection: BullMQ requires maxRetriesPerRequest: null. */
export function createConsumerConnection(url: string): Redis {
  return new Redis(url, { maxRetriesPerRequest: null, connectionName: "melp-worker-consumer" });
}

/** Resolves false instead of throwing; bounded by timeoutMs. */
export async function pingRedis(redis: Redis, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      redis.ping().then(
        (reply) => reply === "PONG",
        () => false,
      ),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Redis's eviction policy, or undefined when the server does not report it. */
export async function evictionPolicy(redis: Redis): Promise<string | undefined> {
  const info = await redis.info("memory");
  return /^maxmemory_policy:(\S+)/m.exec(info)?.[1];
}

/** Waits until the connection is ready, or the timeout passes; never throws. */
export async function waitForReady(redis: Redis, timeoutMs: number): Promise<boolean> {
  if (redis.status === "ready") return true;
  let timer: NodeJS.Timeout | undefined;
  let onReady: (() => void) | undefined;
  try {
    return await new Promise<boolean>((resolve) => {
      onReady = () => resolve(true);
      redis.once("ready", onReady);
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
  } finally {
    clearTimeout(timer);
    if (onReady) redis.off("ready", onReady);
  }
}
