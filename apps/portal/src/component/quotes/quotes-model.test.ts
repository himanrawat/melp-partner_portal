import { describe, expect, it } from "vitest";
import type { QuoteDetail } from "@melp/contracts/draft";
import { nextAction, progressSteps } from "./quotes-model";

const AT = "2026-12-11T09:00:00Z";
const base: QuoteDetail = {
  id: "6f1a2b3c-4d5e-4f60-8a1b-000000000001",
  reference: "Q-1",
  customer: "Northwind Test",
  status: "in_review",
  total: null,
  updatedAt: AT,
  order: { state: "none" },
  customerId: null,
  dealId: null,
  requestedBy: "Alex Morgan",
  requestedAt: AT,
  startOn: "2027-01-01",
  validUntil: null,
  note: null,
  lines: [
    {
      id: "6f1a2b3c-4d5e-4f60-8a1b-000000000002",
      productId: "plan-a",
      product: "Plan A",
      quantity: 1,
      termMonths: 12,
      unitPrice: null,
      discountBps: null,
      total: null,
    },
  ],
  decision: { state: "waiting", dueBy: null },
  document: { state: "none" },
  activity: [],
  actions: { reply: false, withdraw: true, retryDocument: false },
  refreshedAt: AT,
};
const states = (q: QuoteDetail) => progressSteps(q).map((s) => s.state);
const approved = (over: Partial<QuoteDetail>): QuoteDetail => ({
  ...base,
  status: "approved",
  decision: { state: "approved", at: AT, by: "Finance" },
  ...over,
});

describe("progressSteps", () => {
  it("waits for finance first", () => {
    expect(states(base)).toEqual(["done", "current", "waiting", "waiting"]);
  });
  it("marks a decision that needs the partner, or failed, as blocked", () => {
    expect(
      states({
        ...base,
        status: "changes_requested",
        decision: { state: "changes_requested", at: AT, by: "F", reason: "r" },
      }),
    ).toEqual(["done", "blocked", "waiting", "waiting"]);
    expect(states({ ...base, decision: { state: "failed", at: AT } })).toEqual([
      "done",
      "blocked",
      "waiting",
      "waiting",
    ]);
  });
  it("follows the document and the order after approval", () => {
    expect(states(approved({}))).toEqual(["done", "done", "waiting", "waiting"]);
    expect(states(approved({ document: { state: "generating", since: AT } }))).toEqual([
      "done",
      "done",
      "current",
      "waiting",
    ]);
    expect(states(approved({ document: { state: "failed", at: AT } }))).toEqual(["done", "done", "blocked", "waiting"]);
    expect(
      states(
        approved({
          document: { state: "ready", url: "https://f.example/q.pdf", version: 1, at: AT },
          order: { state: "created", reference: "O-1", at: AT },
        }),
      ),
    ).toEqual(["done", "done", "done", "done"]);
  });
  it("stops only the steps not reached once the request ends", () => {
    expect(states({ ...base, status: "withdrawn" })).toEqual(["done", "stopped", "stopped", "stopped"]);
    // changes finance asked for stay on record after a withdrawal
    expect(
      states({ ...base, status: "withdrawn", decision: { state: "changes_requested", at: AT, by: "F", reason: "r" } }),
    ).toEqual(["done", "blocked", "stopped", "stopped"]);
    // the rejection is finance's decision, shown with its reason
    expect(
      states({ ...base, status: "rejected", decision: { state: "rejected", at: AT, by: "F", reason: "r" } }),
    ).toEqual(["done", "blocked", "stopped", "stopped"]);
    // an order already under way when the quote expires keeps its state
    expect(
      states(
        approved({
          status: "expired",
          document: { state: "ready", url: "https://f.example/q.pdf", version: 1, at: AT },
          order: { state: "pending", since: AT },
        }),
      ),
    ).toEqual(["done", "done", "done", "current"]);
    expect(
      states(
        approved({
          status: "expired",
          document: { state: "ready", url: "https://f.example/q.pdf", version: 1, at: AT },
        }),
      ),
    ).toEqual(["done", "done", "done", "stopped"]);
  });
});

describe("nextAction", () => {
  it("puts the person's permitted action first", () => {
    expect(nextAction({ ...base, actions: { reply: true, withdraw: true, retryDocument: false } })).toBe("reply");
    expect(nextAction(approved({ actions: { reply: false, withdraw: false, retryDocument: true } }))).toBe(
      "retryDocument",
    );
  });
  it("otherwise says what Melp is doing", () => {
    expect(nextAction(base)).toBe("awaitDecision");
    expect(nextAction(approved({ order: { state: "pending", since: AT } }))).toBe("awaitOrder");
    expect(nextAction(approved({ document: { state: "generating", since: AT } }))).toBe("awaitDocument");
    expect(nextAction(approved({}))).toBe("awaitDocumentStart");
    expect(nextAction(approved({ document: { state: "failed", at: AT } }))).toBe("documentFailed");
    expect(
      nextAction(approved({ document: { state: "ready", url: "https://f.example/q.pdf", version: 1, at: AT } })),
    ).toBe("awaitOperator");
    expect(nextAction({ ...base, status: "withdrawn" })).toBe("none");
    expect(nextAction(approved({ status: "expired", order: { state: "pending", since: AT } }))).toBe("awaitOrder");
    expect(nextAction(approved({ status: "expired" }))).toBe("none");
    expect(nextAction(approved({ status: "expired", document: { state: "generating", since: AT } }))).toBe(
      "awaitDocument",
    );
  });
});
