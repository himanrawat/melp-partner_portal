import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineOutboxEvent, defineOutboxRegistry, OUTBOX_REGISTRY } from "./outbox.js";
import { lockViolations, registryToLock, type OutboxRegistryLock } from "./outbox-registry-lock.js";
import lockFile from "./outbox-registry.lock.json" with { type: "json" };

const committedLock: OutboxRegistryLock = lockFile;

describe("the outbox registry lock", () => {
  it("matches OUTBOX_REGISTRY exactly: update src/outbox-registry.lock.json in the same change", () => {
    const current = registryToLock(OUTBOX_REGISTRY);
    expect(lockViolations(committedLock, current)).toEqual([]);
    expect(Object.keys(current).filter((key) => !(key in committedLock))).toEqual([]);
  });

  const event = defineOutboxEvent({ topic: "deal.accepted", schemaVersion: 1, payload: z.object({}) });
  const baseline = registryToLock(defineOutboxRegistry([{ event, consumers: ["ledger.a", "notify.b"] }]));

  it("allows new pairs and reordered consumers", () => {
    const v2 = defineOutboxEvent({ topic: "deal.accepted", schemaVersion: 2, payload: z.object({}) });
    const current = registryToLock(
      defineOutboxRegistry([
        { event, consumers: ["notify.b", "ledger.a"] },
        { event: v2, consumers: ["ledger.a", "notify.b", "ledger.c"] },
      ]),
    );
    expect(lockViolations(baseline, current)).toEqual([]);
  });

  it("refuses a removed pair, an added consumer and a removed consumer", () => {
    expect(lockViolations(baseline, {})).toEqual([expect.stringContaining("deal.accepted@1 was removed")]);
    expect(lockViolations(baseline, { "deal.accepted@1": ["ledger.a", "notify.b", "ledger.c"] })).toEqual([
      expect.stringContaining("consumers changed"),
    ]);
    expect(lockViolations(baseline, { "deal.accepted@1": ["ledger.a"] })).toEqual([
      expect.stringContaining("consumers changed"),
    ]);
  });
});
