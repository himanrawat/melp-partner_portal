import { defineOutboxEvent, defineOutboxRegistry } from "@melp/contracts";
import { UnrecoverableError } from "bullmq";
import type { Redis } from "ioredis";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  BlockedConsumerError,
  ConsumerHost,
  MissingConsumerError,
  PermanentConsumerError,
  type OutboxConsumer,
} from "./consumer-host.js";
import { EnqueueFailedError, EnqueueTimeoutError, withDeadline } from "./outbox-queues.js";
import { errorType } from "./relay.js";

const event = defineOutboxEvent({ topic: "deal.accepted", schemaVersion: 1, payload: z.object({}) });
const registry = defineOutboxRegistry([{ event, consumers: ["ledger.a"] }]);
const noRedis = () => ({}) as Redis;
const options = { prefix: "t", concurrency: 1 };
const noBlock = async () => false;
const recorded = async () => true;
const job = { eventId: "6f1d2c3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f", topic: "deal.accepted", schemaVersion: 1 };

const consumer = (name: string, process: OutboxConsumer["process"] = async () => undefined): OutboxConsumer => ({
  name,
  process,
});

describe("ConsumerHost", () => {
  it("refuses to start when a declared consumer has no handler, or a handler is not declared", () => {
    expect(() => new ConsumerHost([], registry, noRedis, options, noBlock).assertComplete()).toThrow(
      /ledger\.a is declared but has no handler/,
    );
    expect(() =>
      new ConsumerHost(
        [consumer("ledger.a"), consumer("ledger.b")],
        registry,
        noRedis,
        options,
        noBlock,
      ).assertComplete(),
    ).toThrow(MissingConsumerError);
    expect(() =>
      new ConsumerHost([consumer("ledger.a")], registry, noRedis, options, noBlock).assertComplete(),
    ).not.toThrow();
  });

  it("never completes a job it does not recognise", async () => {
    const calls: unknown[] = [];
    const a = consumer("ledger.a", async (j) => void calls.push(j));
    const host = new ConsumerHost([a], registry, noRedis, options, noBlock);
    for (const data of [
      { ...job, topic: "deal.unknown" },
      { ...job, schemaVersion: 2 },
      { ...job, payload: { secret: 1 } },
      { eventId: "not-a-uuid", topic: "deal.accepted", schemaVersion: 1 },
    ]) {
      await expect(host.handle(a, data)).rejects.toBeInstanceOf(UnrecoverableError);
    }
    expect(calls).toEqual([]);
    await host.handle(a, job);
    expect(calls).toEqual([job]);
  });

  it("retries a permanent error that was not durably recorded, and never stores an unsafe type", async () => {
    for (const thrown of [new PermanentConsumerError("InvalidPayload"), new UnrecoverableError("jane@example.com")]) {
      const c = consumer("ledger.a", async () => {
        throw thrown;
      });
      const error = await new ConsumerHost([c], registry, noRedis, options, noBlock)
        .handle(c, job)
        .catch((e: Error) => e);
      expect(error).toMatchObject({ name: "ConsumerAttemptError" });
      expect(JSON.stringify({ m: (error as Error).message, s: (error as Error).stack })).not.toContain(
        "jane@example.com",
      );
    }
    expect(new PermanentConsumerError("jane@example.com").errorType).toBe("Error");
    const blocked = consumer("ledger.a", async () => {
      throw new BlockedConsumerError("jane@example.com");
    });
    const error = await new ConsumerHost([blocked], registry, noRedis, options, recorded)
      .handle(blocked, job)
      .catch((e: Error) => e);
    expect(error).toMatchObject({ name: "UnrecoverableError", message: "Error" });
  });

  it("ends retries for a BlockedConsumerError only when the block row exists", async () => {
    const claimsBlocked = consumer("ledger.a", async () => {
      throw new BlockedConsumerError("InvalidPayload");
    });
    for (const verifier of [noBlock, async () => Promise.reject(new Error("db down"))]) {
      await expect(
        new ConsumerHost([claimsBlocked], registry, noRedis, options, verifier).handle(claimsBlocked, job),
      ).rejects.toMatchObject({
        name: "ConsumerAttemptError",
        message: "UnrecordedBlock",
      });
    }
  });

  it("stores only an error's type: verified blocks stop retries, others are retried", async () => {
    const permanent = consumer("ledger.a", async () => {
      throw new BlockedConsumerError("InvalidPayload");
    });
    await expect(
      new ConsumerHost([permanent], registry, noRedis, options, recorded).handle(permanent, job),
    ).rejects.toMatchObject({
      name: "UnrecoverableError",
      message: "InvalidPayload",
    });
    const transient = consumer("ledger.a", async () => {
      throw new TypeError("customer jane@example.com not found");
    });
    const error = await new ConsumerHost([transient], registry, noRedis, options, noBlock)
      .handle(transient, job)
      .catch((e: Error) => e);
    expect(error).toMatchObject({ name: "ConsumerAttemptError", message: "TypeError" });
    expect(String((error as Error).stack)).not.toContain("jane@example.com");
  });
});

describe("errorType and withDeadline", () => {
  it("keeps a safe class name, never a message", () => {
    expect(errorType(new TypeError("x"))).toBe("TypeError");
    expect(errorType(Object.assign(new Error("x"), { name: "bad name: jane@example.com" }))).toBe("Error");
    expect(errorType("a string")).toBe("Error");
  });

  it("turns a slow call into EnqueueTimeoutError and any failure into EnqueueFailedError", async () => {
    const started = Date.now();
    await expect(withDeadline(Date.now() + 50, () => new Promise(() => undefined))).rejects.toBeInstanceOf(
      EnqueueTimeoutError,
    );
    expect(Date.now() - started).toBeLessThan(1_000);
    await expect(
      withDeadline(Date.now() + 1_000, () => Promise.reject(new Error("redis said jane@example.com"))),
    ).rejects.toEqual(new EnqueueFailedError());
    await expect(
      withDeadline(Date.now() + 1_000, () => Promise.reject(new Error("Command timed out"))),
    ).rejects.toBeInstanceOf(EnqueueTimeoutError);
  });
});
