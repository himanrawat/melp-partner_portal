import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  InvalidOutboxEventDefinitionError,
  OUTBOX_REGISTRY,
  defineOutboxEvent,
  defineOutboxRegistry,
  outboxEventKey,
} from "./outbox.js";

describe("defineOutboxEvent", () => {
  it("accepts an area.event topic and a positive version", () => {
    const event = defineOutboxEvent({
      topic: "deal.accepted",
      schemaVersion: 1,
      payload: z.object({ dealId: z.uuid() }),
    });
    expect(outboxEventKey(event)).toBe("deal.accepted@1");
    expect(Object.isFrozen(event)).toBe(true);
  });

  it.each([["DealAccepted"], ["deal"], ["deal.Accepted"], ["deal..accepted"]])("rejects topic %s", (topic) => {
    expect(() => defineOutboxEvent({ topic, schemaVersion: 1, payload: z.object({}) })).toThrow(
      InvalidOutboxEventDefinitionError,
    );
  });

  it.each([[0], [1.5], [40_000]])("rejects schemaVersion %s", (schemaVersion) => {
    expect(() => defineOutboxEvent({ topic: "deal.accepted", schemaVersion, payload: z.object({}) })).toThrow(
      InvalidOutboxEventDefinitionError,
    );
  });
});

describe("defineOutboxRegistry", () => {
  const dealAccepted = defineOutboxEvent({ topic: "deal.accepted", schemaVersion: 1, payload: z.object({}) });

  it("looks events up by topic@version with their consumers", () => {
    const registry = defineOutboxRegistry([{ event: dealAccepted, consumers: ["ledger.post_earning"] }]);
    expect(registry["deal.accepted@1"]?.event).toBe(dealAccepted);
    expect(registry["deal.accepted@1"]?.consumers).toEqual(["ledger.post_earning"]);
    expect(registry["deal.accepted@2"]).toBeUndefined();
    expect(Object.isFrozen(registry)).toBe(true);
  });

  it("rejects a duplicate pair", () => {
    expect(() =>
      defineOutboxRegistry([
        { event: dealAccepted, consumers: ["a.b"] },
        { event: dealAccepted, consumers: ["c.d"] },
      ]),
    ).toThrow(/duplicate deal.accepted@1/);
  });

  it.each([
    ["no consumers", []],
    ["a duplicate consumer", ["a.b", "a.b"]],
    ["an invalid consumer name", ["Ledger"]],
  ])("rejects %s", (_, consumers) => {
    expect(() => defineOutboxRegistry([{ event: dealAccepted, consumers }])).toThrow(/invalid consumers/);
  });

  it("registers each event's consumers before any business producer emits it", () => {
    expect(Object.fromEntries(Object.entries(OUTBOX_REGISTRY).map(([key, r]) => [key, r.consumers]))).toEqual({
      "ledger.journal_requested@1": ["ledger.post_journal"],
      "deals.submitted@1": ["notifications.deal_submitted"],
      "deals.decided@1": ["notifications.deal_decided"],
      "commercial_rules.approved@1": ["notifications.rule_approved"],
    });
  });
});
