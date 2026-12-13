import { describe, expect, it } from "vitest";
import { CustomerDetailSchema, CustomerListResponseSchema } from "./customers.js";

const AT = "2026-12-11T09:00:00Z";
const customer = {
  id: "6f1a2b3c-4d5e-4f60-8a1b-2c3d4e5f6a01",
  name: "Northwind Test",
  country: "india",
  status: "active",
  users: 40,
  customerSince: "2026-03-01",
  renewsOn: "2027-03-01",
};

describe("CustomerListResponseSchema", () => {
  it("accepts a pilot account's customers", () => {
    expect(
      CustomerListResponseSchema.safeParse({
        access: { granted: true },
        items: [customer],
        total: 1,
        assigned: 1,
        refreshedAt: AT,
      }).success,
    ).toBe(true);
  });

  it("never carries customers for an account without the pilot grant", () => {
    const denied = {
      access: { granted: false, reason: "not_pilot" },
      items: [],
      total: 0,
      assigned: 0,
      refreshedAt: AT,
    };
    expect(CustomerListResponseSchema.safeParse(denied).success).toBe(true);
    expect(CustomerListResponseSchema.safeParse({ ...denied, items: [customer], total: 1, assigned: 1 }).success).toBe(
      false,
    );
  });

  it("rejects granted lists whose counts disagree", () => {
    const granted = { access: { granted: true }, refreshedAt: AT };
    expect(CustomerListResponseSchema.safeParse({ ...granted, items: [customer], total: 1, assigned: 0 }).success).toBe(
      false,
    );
    expect(CustomerListResponseSchema.safeParse({ ...granted, items: [customer], total: 0, assigned: 1 }).success).toBe(
      false,
    );
    expect(CustomerListResponseSchema.safeParse({ ...granted, items: [], total: 2, assigned: 1 }).success).toBe(false);
    expect(CustomerListResponseSchema.safeParse({ ...granted, items: [customer], total: 3, assigned: 5 }).success).toBe(
      false,
    );
    expect(CustomerListResponseSchema.safeParse({ ...granted, items: [customer], total: 1, assigned: 5 }).success).toBe(
      true,
    );
  });

  it("lists each customer once", () => {
    expect(
      CustomerListResponseSchema.safeParse({
        access: { granted: true },
        items: [customer, customer],
        total: 2,
        assigned: 2,
        refreshedAt: AT,
      }).success,
    ).toBe(false);
  });

  it("requires a reason when access is not granted", () => {
    expect(
      CustomerListResponseSchema.safeParse({
        access: { granted: false },
        items: [],
        total: 0,
        assigned: 0,
        refreshedAt: AT,
      }).success,
    ).toBe(false);
  });
});

describe("CustomerDetailSchema", () => {
  const detail = {
    ...customer,
    website: "https://northwind.example",
    contact: { name: "Kim Lee", email: "kim@northwind.example" },
    owner: "Ana Silva",
    dealId: null,
    subscriptions: [],
    refreshedAt: AT,
  };

  it("accepts a customer with its subscriptions", () => {
    const subscription = {
      id: "6f1a2b3c-4d5e-4f60-8a1b-2c3d4e5f6a02",
      product: "Melp Business",
      users: 40,
      status: "active",
      startedOn: "2026-03-01",
      renewsOn: null,
    };
    expect(CustomerDetailSchema.safeParse({ ...detail, subscriptions: [subscription] }).success).toBe(true);
    expect(CustomerDetailSchema.safeParse({ ...detail, subscriptions: [subscription, subscription] }).success).toBe(
      false,
    );
  });

  it("only links a website over https and rejects unknown fields", () => {
    expect(CustomerDetailSchema.safeParse({ ...detail, website: "javascript:alert(1)" }).success).toBe(false);
    expect(CustomerDetailSchema.safeParse({ ...detail, revenue: 1 }).success).toBe(false);
  });
});
