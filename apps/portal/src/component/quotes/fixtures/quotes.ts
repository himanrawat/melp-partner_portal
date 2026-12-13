import type {
  Money,
  QuoteDetail,
  QuoteListResponse,
  QuoteRequest,
  QuoteSummary,
  RequestOptions,
} from "@melp/contracts/draft";

/*
 * Development preview only (quotes-dev-preview.tsx); never imported by a
 * production page. Fictional companies; product names, terms, prices,
 * discounts and currency are samples, not Melp's price book or discount
 * schedule.
 */

export type SampleId = "pilot" | "none" | "not_pilot" | "role";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const at = (now: Date, ms: number) => new Date(now.getTime() + ms).toISOString();
const day = (now: Date, days: number) => at(now, days * DAY).slice(0, 10);
const uuid = (n: number) => `3c9e1f7a-2b4d-4e6f-8a1c-${String(n).padStart(12, "0")}`;
/** Sample currency for the preview only. */
const SAMPLE_CURRENCY = "USD";
const sample = (amountMinor: string): Money => ({ amountMinor, currency: SAMPLE_CURRENCY });

export const sampleOptions: RequestOptions = {
  products: [
    { id: "sample-business", name: "Sample Business plan", termsMonths: [12, 24, 36] },
    { id: "sample-enterprise", name: "Sample Enterprise plan", termsMonths: [12, 36] },
    { id: "sample-addon", name: "Sample add-on", termsMonths: [12] },
  ],
  customers: [
    { id: "8b4d2e6f-7a1c-4d3e-9f5a-000000000001", name: "Brennwald Freight" },
    { id: "8b4d2e6f-7a1c-4d3e-9f5a-000000000002", name: "Marisol Health Network" },
  ],
  deals: [{ id: "5e2c7a90-1b3d-4f5e-8a6c-000000000001", company: "Brennwald Freight" }],
};

const line = (n: number, productId: string, product: string, quantity: number, termMonths: number) => ({
  id: uuid(100 + n),
  productId,
  product,
  quantity,
  termMonths,
  unitPrice: null,
  discountBps: null,
  total: null,
});
const noActions = { reply: false, withdraw: false, retryDocument: false };

export function sampleQuotes(now: Date): readonly QuoteDetail[] {
  const refreshedAt = now.toISOString();
  const base = {
    customerId: null,
    dealId: null,
    requestedBy: "Alex Morgan",
    note: null,
    validUntil: null,
    refreshedAt,
  };
  return [
    {
      ...base,
      id: uuid(1),
      reference: "SAMPLE-Q-1042",
      customer: "Brennwald Freight",
      customerId: sampleOptions.customers[0]?.id ?? null,
      dealId: sampleOptions.deals[0]?.id ?? null,
      status: "approved",
      total: sample("4104000"),
      updatedAt: at(now, -2 * HOUR),
      requestedAt: at(now, -6 * DAY),
      startOn: day(now, 20),
      validUntil: day(now, 30),
      order: { state: "pending", since: at(now, -2 * HOUR) },
      lines: [
        {
          ...line(1, "sample-business", "Sample Business plan", 160, 24),
          unitPrice: sample("28500"),
          discountBps: 1200,
          total: sample("4012800"),
        },
        {
          ...line(2, "sample-addon", "Sample add-on", 20, 12),
          unitPrice: sample("4800"),
          discountBps: 500,
          total: sample("91200"),
        },
      ],
      decision: { state: "approved", at: at(now, -1 * DAY), by: "Sample finance approver" },
      document: {
        state: "ready",
        url: "https://files.melp.example/sample-q-1042.pdf",
        version: 1,
        at: at(now, -20 * HOUR),
      },
      activity: [
        {
          id: uuid(201),
          at: at(now, -6 * DAY),
          actor: "partner",
          who: "Alex Morgan",
          text: "Renewal with 20 more add-on seats.",
        },
        {
          id: uuid(202),
          at: at(now, -1 * DAY),
          actor: "melp",
          who: "Sample finance approver",
          text: "Approved under the current reseller schedule.",
        },
      ],
      actions: noActions,
    },
    {
      ...base,
      id: uuid(2),
      reference: "SAMPLE-Q-1051",
      customer: "Marisol Health Network",
      customerId: sampleOptions.customers[1]?.id ?? null,
      status: "changes_requested",
      total: null,
      updatedAt: at(now, -5 * HOUR),
      requestedAt: at(now, -3 * DAY),
      startOn: day(now, 14),
      order: { state: "none" },
      lines: [line(3, "sample-enterprise", "Sample Enterprise plan", 40, 36)],
      decision: {
        state: "changes_requested",
        at: at(now, -5 * HOUR),
        by: "Sample finance approver",
        reason: "Please confirm the user count: the trial has 25 users and the request names 40.",
      },
      document: { state: "none" },
      activity: [
        {
          id: uuid(203),
          at: at(now, -5 * HOUR),
          actor: "melp",
          who: "Sample finance approver",
          text: "Asked to confirm the user count.",
        },
      ],
      actions: { reply: true, withdraw: true, retryDocument: false },
    },
    {
      ...base,
      id: uuid(3),
      reference: "SAMPLE-Q-1060",
      customer: "Ostrava Fieldworks",
      status: "in_review",
      total: null,
      updatedAt: at(now, -1 * DAY),
      requestedAt: at(now, -1 * DAY),
      startOn: day(now, 40),
      note: "New office opening in the spring.",
      order: { state: "none" },
      lines: [line(4, "sample-business", "Sample Business plan", 60, 12)],
      decision: { state: "waiting", dueBy: at(now, 2 * DAY) },
      document: { state: "none" },
      activity: [],
      actions: { reply: false, withdraw: true, retryDocument: false },
    },
    {
      ...base,
      id: uuid(4),
      reference: "SAMPLE-Q-1033",
      customer: "Kestrel Engineering",
      status: "approved",
      total: sample("1368000"),
      updatedAt: at(now, -3 * HOUR),
      requestedAt: at(now, -12 * DAY),
      startOn: day(now, 5),
      validUntil: day(now, 18),
      order: { state: "none" },
      lines: [
        {
          ...line(5, "sample-enterprise", "Sample Enterprise plan", 50, 12),
          unitPrice: sample("30400"),
          discountBps: 1000,
          total: sample("1368000"),
        },
      ],
      decision: { state: "approved", at: at(now, -2 * DAY), by: "Sample finance approver" },
      document: { state: "failed", at: at(now, -3 * HOUR) },
      activity: [],
      actions: { reply: false, withdraw: false, retryDocument: true },
    },
    {
      ...base,
      id: uuid(5),
      reference: "SAMPLE-Q-0998",
      customer: "Brennwald Freight",
      status: "rejected",
      total: null,
      updatedAt: at(now, -30 * DAY),
      requestedAt: at(now, -34 * DAY),
      startOn: day(now, -20),
      order: { state: "none" },
      lines: [line(6, "sample-addon", "Sample add-on", 400, 12)],
      decision: {
        state: "rejected",
        at: at(now, -30 * DAY),
        by: "Sample finance approver",
        reason: "The add-on needs a base plan on the same order.",
      },
      document: { state: "none" },
      activity: [],
      actions: noActions,
    },
  ];
}

export function toSummary(q: QuoteDetail): QuoteSummary {
  return {
    id: q.id,
    reference: q.reference,
    customer: q.customer,
    status: q.status,
    order: q.order.state,
    total: q.total,
    updatedAt: q.updatedAt,
  };
}

export function sampleList(id: SampleId, quotes: readonly QuoteDetail[], now: Date): QuoteListResponse {
  const refreshedAt = now.toISOString();
  if (id === "not_pilot")
    return {
      access: { granted: false, reason: "not_pilot" },
      request: { allowed: false, reason: "not_pilot" },
      items: [],
      total: 0,
      refreshedAt,
    };
  const items = id === "pilot" ? quotes.map(toSummary) : [];
  const request =
    id === "role"
      ? { allowed: false as const, reason: "role" as const }
      : { allowed: true as const, options: sampleOptions };
  return { access: { granted: true }, request, items, total: items.length, refreshedAt };
}

/** A new request as the preview's stand-in API would record it: waiting for finance, with no price. */
export function newQuote(id: number, request: QuoteRequest, now: Date): QuoteDetail {
  const { customer: asked } = request;
  const customerId = asked.kind === "existing" ? asked.customerId : null;
  let customer = "Sample customer";
  if (asked.kind === "new") customer = asked.company;
  else customer = sampleOptions.customers.find((c) => c.id === asked.customerId)?.name ?? customer;
  return {
    id: uuid(900 + id),
    reference: `SAMPLE-Q-${2000 + id}`,
    customer,
    status: "requested",
    total: null,
    updatedAt: now.toISOString(),
    order: { state: "none" },
    customerId,
    dealId: request.dealId,
    requestedBy: "Alex Morgan",
    requestedAt: now.toISOString(),
    startOn: request.startOn,
    validUntil: null,
    note: request.note,
    lines: request.lines.map((l, i) => {
      const product = sampleOptions.products.find((p) => p.id === l.productId);
      return line(900 + id * 10 + i, l.productId, product?.name ?? l.productId, l.quantity, l.termMonths);
    }),
    decision: { state: "waiting", dueBy: null },
    document: { state: "none" },
    activity: [],
    actions: { reply: false, withdraw: true, retryDocument: false },
    refreshedAt: now.toISOString(),
  };
}
