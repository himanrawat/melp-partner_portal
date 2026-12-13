import { describe, expect, it } from "vitest";
import {
  MoneySchema,
  QuoteDetailSchema,
  QuoteListResponseSchema,
  QuoteRequestSchema,
  QuoteSummarySchema,
} from "./quotes.js";

const AT = "2026-12-11T09:00:00Z";
const ID = (n: number) => `6f1a2b3c-4d5e-4f60-8a1b-${String(n).padStart(12, "0")}`;
const usd = (amountMinor: string) => ({ amountMinor, currency: "USD" });
const options = { products: [{ id: "plan-a", name: "Plan A", termsMonths: [12] }], customers: [], deals: [] };
const summary = {
  id: ID(1),
  reference: "Q-1",
  customer: "Northwind Test",
  status: "in_review",
  order: "none",
  total: null,
  updatedAt: AT,
};
const line = {
  id: ID(2),
  productId: "plan-a",
  product: "Plan A",
  quantity: 10,
  termMonths: 12,
  unitPrice: null,
  discountBps: null,
  total: null,
};
const pending = {
  ...summary,
  order: { state: "none" },
  customerId: null,
  dealId: null,
  requestedBy: "Alex Morgan",
  requestedAt: AT,
  startOn: "2027-01-01",
  validUntil: null,
  note: null,
  lines: [line],
  decision: { state: "waiting", dueBy: null },
  document: { state: "none" },
  activity: [],
  actions: { reply: false, withdraw: true, retryDocument: false },
  refreshedAt: AT,
};
const approved = {
  ...pending,
  status: "approved",
  total: usd("90000"),
  validUntil: "2027-01-31",
  lines: [{ ...line, unitPrice: usd("1000"), discountBps: 1000, total: usd("90000") }],
  decision: { state: "approved", at: AT, by: "Finance Approver" },
  document: { state: "ready", url: "https://files.example/q-1.pdf", version: 1, at: AT },
  actions: { reply: false, withdraw: false, retryDocument: false },
};
const noActions = { reply: false, withdraw: false, retryDocument: false };

describe("MoneySchema", () => {
  it("takes integer minor units as a decimal string and an ISO 4217 code", () => {
    expect(MoneySchema.safeParse(usd("12345")).success).toBe(true);
    expect(MoneySchema.safeParse(usd("0")).success).toBe(true);
    for (const amountMinor of ["-1", "01", "1.5", "1e3", ""])
      expect(MoneySchema.safeParse(usd(amountMinor)).success).toBe(false);
    expect(MoneySchema.safeParse({ amountMinor: "1", currency: "usd" }).success).toBe(false);
  });
  it("refuses a code that ISO 4217 does not assign", () => {
    expect(MoneySchema.safeParse({ amountMinor: "1", currency: "ZZZ" }).success).toBe(false);
    for (const currency of ["EUR", "JPY", "BHD", "INR"])
      expect(MoneySchema.safeParse({ amountMinor: "1", currency }).success).toBe(true);
  });
});

describe("RequestOptions", () => {
  const list = { access: { granted: true }, request: { allowed: true, options }, items: [], total: 0, refreshedAt: AT };
  it("names each product, term, customer and deal once", () => {
    const product = options.products[0];
    expect(
      QuoteListResponseSchema.safeParse({
        ...list,
        request: { allowed: true, options: { ...options, products: [product, product] } },
      }).success,
    ).toBe(false);
    expect(
      QuoteListResponseSchema.safeParse({
        ...list,
        request: { allowed: true, options: { ...options, products: [{ ...product, termsMonths: [12, 12] }] } },
      }).success,
    ).toBe(false);
    const customer = { id: ID(8), name: "Northwind Test" };
    expect(
      QuoteListResponseSchema.safeParse({
        ...list,
        request: { allowed: true, options: { ...options, customers: [customer, customer] } },
      }).success,
    ).toBe(false);
  });
});

describe("QuoteListResponseSchema", () => {
  const list = {
    access: { granted: true },
    request: { allowed: true, options },
    items: [summary],
    total: 1,
    refreshedAt: AT,
  };
  it("accepts a pilot account's quotes", () => {
    expect(QuoteListResponseSchema.safeParse(list).success).toBe(true);
  });
  it("lists each quote once", () => {
    expect(QuoteListResponseSchema.safeParse({ ...list, items: [summary, summary], total: 2 }).success).toBe(false);
  });
  it("gives an account without the grant no quotes and no request", () => {
    const denied = {
      access: { granted: false, reason: "not_pilot" },
      request: { allowed: false, reason: "not_pilot" },
      items: [],
      total: 0,
      refreshedAt: AT,
    };
    expect(QuoteListResponseSchema.safeParse(denied).success).toBe(true);
    expect(QuoteListResponseSchema.safeParse({ ...denied, items: [summary], total: 1 }).success).toBe(false);
    expect(QuoteListResponseSchema.safeParse({ ...denied, request: { allowed: true, options } }).success).toBe(false);
  });
  it("returns every match, so the total agrees with the items", () => {
    expect(QuoteListResponseSchema.safeParse({ ...list, total: 0 }).success).toBe(false);
    expect(QuoteListResponseSchema.safeParse({ ...list, total: 2 }).success).toBe(false);
  });
});

describe("QuoteSummarySchema", () => {
  it("shows no total or order before approval", () => {
    expect(QuoteSummarySchema.safeParse(summary).success).toBe(true);
    expect(QuoteSummarySchema.safeParse({ ...summary, total: usd("1000") }).success).toBe(false);
    expect(QuoteSummarySchema.safeParse({ ...summary, order: "created" }).success).toBe(false);
  });
  it("gives an approved or expired quote its total", () => {
    expect(
      QuoteSummarySchema.safeParse({ ...summary, status: "approved", total: usd("1000"), order: "created" }).success,
    ).toBe(true);
    expect(QuoteSummarySchema.safeParse({ ...summary, status: "expired", total: null }).success).toBe(false);
  });
});

describe("QuoteDetailSchema", () => {
  it("accepts a request waiting for finance, with no prices", () => {
    expect(QuoteDetailSchema.safeParse(pending).success).toBe(true);
  });
  it("shows no price before approval", () => {
    expect(QuoteDetailSchema.safeParse({ ...pending, total: usd("1") }).success).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...pending, lines: [{ ...line, discountBps: 500 }] }).success).toBe(false);
  });
  it("prices every line once approved, in one currency", () => {
    expect(QuoteDetailSchema.safeParse(approved).success).toBe(true);
    expect(
      QuoteDetailSchema.safeParse({
        ...approved,
        lines: [{ ...line, unitPrice: usd("1000"), discountBps: null, total: usd("1") }],
      }).success,
    ).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...approved, total: { amountMinor: "90000", currency: "EUR" } }).success).toBe(
      false,
    );
  });
  it("gives an approved or expired quote its validity date", () => {
    expect(QuoteDetailSchema.safeParse({ ...approved, validUntil: null }).success).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...approved, status: "expired", validUntil: null }).success).toBe(false);
  });
  it("has no document, order or validity before approval", () => {
    expect(QuoteDetailSchema.safeParse({ ...pending, order: { state: "pending", since: AT } }).success).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...pending, document: { state: "generating", since: AT } }).success).toBe(
      false,
    );
  });
  it("keeps status and decision in step", () => {
    expect(QuoteDetailSchema.safeParse({ ...pending, status: "approved" }).success).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...approved, status: "expired" }).success).toBe(true);
    // a stopped request carries the decision that stopped it, with its reason
    expect(QuoteDetailSchema.safeParse({ ...pending, status: "rejected" }).success).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...pending, status: "expired" }).success).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...pending, status: "withdrawn", actions: noActions }).success).toBe(true);
    expect(QuoteDetailSchema.safeParse({ ...pending, decision: { state: "failed", at: AT } }).success).toBe(true);
  });
  it("refuses duplicate lines or activity entries", () => {
    expect(QuoteDetailSchema.safeParse({ ...pending, lines: [line, { ...line, productId: "plan-b" }] }).success).toBe(
      false,
    );
    const entry = { id: ID(7), at: AT, actor: "partner", who: "Alex Morgan", text: "Requested." };
    expect(QuoteDetailSchema.safeParse({ ...pending, activity: [entry] }).success).toBe(true);
    expect(QuoteDetailSchema.safeParse({ ...pending, activity: [entry, entry] }).success).toBe(false);
  });
  it("offers only the actions the quote's state allows", () => {
    expect(QuoteDetailSchema.safeParse({ ...pending, actions: { ...noActions, reply: true } }).success).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...approved, actions: { ...noActions, withdraw: true } }).success).toBe(false);
    expect(QuoteDetailSchema.safeParse({ ...approved, actions: { ...noActions, retryDocument: true } }).success).toBe(
      false,
    );
    expect(
      QuoteDetailSchema.safeParse({
        ...approved,
        document: { state: "failed", at: AT },
        actions: { ...noActions, retryDocument: true },
      }).success,
    ).toBe(true);
    const changes = {
      ...pending,
      status: "changes_requested",
      decision: { state: "changes_requested", at: AT, by: "F", reason: "r" },
    };
    expect(
      QuoteDetailSchema.safeParse({ ...changes, actions: { reply: true, withdraw: true, retryDocument: false } })
        .success,
    ).toBe(true);
  });
  it("accepts only an HTTPS document link", () => {
    expect(
      QuoteDetailSchema.safeParse({
        ...approved,
        document: { state: "ready", url: "http://files.example/q.pdf", version: 1, at: AT },
      }).success,
    ).toBe(false);
  });
});

describe("QuoteRequestSchema", () => {
  const request = {
    customer: { kind: "new", company: "Northwind Test", country: "india" },
    dealId: null,
    lines: [{ productId: "plan-a", quantity: 5, termMonths: 12 }],
    startOn: "2027-01-01",
    note: null,
  };
  it("accepts a request with no prices", () => {
    expect(QuoteRequestSchema.safeParse(request).success).toBe(true);
  });
  it("refuses a price, an empty request or a product twice", () => {
    expect(
      QuoteRequestSchema.safeParse({
        ...request,
        lines: [{ productId: "plan-a", quantity: 5, termMonths: 12, unitPrice: usd("1") }],
      }).success,
    ).toBe(false);
    expect(QuoteRequestSchema.safeParse({ ...request, lines: [] }).success).toBe(false);
    expect(QuoteRequestSchema.safeParse({ ...request, lines: [request.lines[0], request.lines[0]] }).success).toBe(
      false,
    );
  });
});
