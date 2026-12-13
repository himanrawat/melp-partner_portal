import type { CustomerDetail, CustomerListResponse } from "@melp/contracts/draft";

/*
 * Development preview only (customers-dev-preview.tsx); never imported by a
 * production page. Fictional customers on `.example` domains; product names
 * and user counts are samples, not Melp's catalogue or anyone's real data.
 */

export type SampleId = "pilot" | "none" | "not_pilot" | "affiliate";

const DAY = 86_400_000;
const day = (now: Date, days: number) => new Date(now.getTime() + days * DAY).toISOString().slice(0, 10);
const uuid = (n: number) => `8b4d2e6f-7a1c-4d3e-9f5a-${String(n).padStart(12, "0")}`;

export function sampleCustomers(now: Date): readonly CustomerDetail[] {
  const at = now.toISOString();
  return [
    {
      id: uuid(1),
      name: "Brennwald Freight",
      country: "europe",
      status: "active",
      users: 180,
      customerSince: day(now, -260),
      renewsOn: day(now, 105),
      website: "https://brennwald.example",
      contact: { name: "Ines Moreau", email: "ines@brennwald.example" },
      owner: "Alex Morgan",
      dealId: "5e2c7a90-1b3d-4f5e-8a6c-000000000001",
      subscriptions: [
        {
          id: uuid(101),
          product: "Sample Business plan",
          users: 160,
          status: "active",
          startedOn: day(now, -260),
          renewsOn: day(now, 105),
        },
        {
          id: uuid(102),
          product: "Sample add-on",
          users: 20,
          status: "active",
          startedOn: day(now, -40),
          renewsOn: day(now, 105),
        },
      ],
      refreshedAt: at,
    },
    {
      id: uuid(2),
      name: "Marisol Health Network",
      country: "latin-america",
      status: "trial",
      users: 25,
      customerSince: day(now, -12),
      renewsOn: null,
      website: null,
      contact: { name: "Diego Paredes", email: "diego@marisol.example" },
      owner: "Alex Morgan",
      dealId: null,
      subscriptions: [
        {
          id: uuid(103),
          product: "Sample trial",
          users: 25,
          status: "trial",
          startedOn: day(now, -12),
          renewsOn: null,
        },
      ],
      refreshedAt: at,
    },
    {
      id: uuid(3),
      name: "Kestrel Engineering",
      country: "india",
      status: "paused",
      users: null,
      customerSince: day(now, -500),
      renewsOn: day(now, 20),
      website: "https://kestrel.example",
      contact: null,
      owner: null,
      dealId: null,
      subscriptions: [],
      refreshedAt: at,
    },
  ];
}

export function sampleList(sample: SampleId, customers: readonly CustomerDetail[], now: Date): CustomerListResponse {
  const refreshedAt = now.toISOString();
  if (sample === "not_pilot")
    return { access: { granted: false, reason: "not_pilot" }, items: [], total: 0, assigned: 0, refreshedAt };
  if (sample === "affiliate")
    return { access: { granted: false, reason: "track" }, items: [], total: 0, assigned: 0, refreshedAt };
  const items =
    sample === "pilot"
      ? customers.map(({ id, name, country, status, users, customerSince, renewsOn }) => ({
          id,
          name,
          country,
          status,
          users,
          customerSince,
          renewsOn,
        }))
      : [];
  return { access: { granted: true }, items, total: items.length, assigned: items.length, refreshedAt };
}
