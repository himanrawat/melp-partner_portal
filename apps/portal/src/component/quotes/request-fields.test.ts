import { describe, expect, it } from "vitest";
import type { RequestOptions } from "@melp/contracts/draft";
import { emptyLine, emptyRequest, lineField, toRequest, validate, type RequestValues } from "./request-fields";

const CUSTOMER = "6f1a2b3c-4d5e-4f60-8a1b-000000000009";
const options: RequestOptions = {
  products: [
    { id: "plan-a", name: "Plan A", termsMonths: [12, 24] },
    { id: "plan-b", name: "Plan B", termsMonths: [12] },
  ],
  customers: [{ id: CUSTOMER, name: "Northwind Test" }],
  deals: [],
};
const LINE = { key: "a", productId: "plan-a", quantity: "25", termMonths: "24" };
const filled: RequestValues = {
  ...emptyRequest("a", true),
  customerId: CUSTOMER,
  lines: [LINE],
  startOn: "2027-01-01",
};

describe("validate", () => {
  it("asks for what is required", () => {
    const errors = validate(emptyRequest("a", true), options);
    expect(errors).toMatchObject({
      customerId: "required",
      [lineField("a", "productId")]: "required",
      [lineField("a", "quantity")]: "required",
      startOn: "required",
    });
    expect(errors.dealId).toBeUndefined();
    expect(errors.note).toBeUndefined();
  });
  it("asks a new customer's company and country instead", () => {
    expect(validate({ ...filled, customerKind: "new" }, options)).toEqual({ company: "required", country: "required" });
  });
  it("accepts only whole quantities and a term the product is sold on", () => {
    const line = { key: "a", productId: "plan-b", quantity: "2.5", termMonths: "24" };
    expect(validate({ ...filled, lines: [line] }, options)).toEqual({
      [lineField("a", "quantity")]: "invalid",
      [lineField("a", "termMonths")]: "invalid",
    });
  });
  it("flags a kept choice the API no longer offers", () => {
    const gone = "6f1a2b3c-4d5e-4f60-8a1b-000000000010";
    expect(
      validate({ ...filled, customerId: gone, dealId: gone, lines: [{ ...LINE, productId: "plan-retired" }] }, options),
    ).toEqual({
      customerId: "unavailable",
      dealId: "unavailable",
      [lineField("a", "productId")]: "unavailable",
    });
  });
  it("flags a product named twice on the later line", () => {
    const lines = [LINE, { ...LINE, key: "b" }];
    expect(validate({ ...filled, lines }, options)).toEqual({ [lineField("b", "productId")]: "duplicate" });
  });
});

describe("toRequest", () => {
  it("builds the request with no price", () => {
    expect(toRequest(filled, options)).toEqual({
      customer: { kind: "existing", customerId: CUSTOMER },
      dealId: null,
      lines: [{ productId: "plan-a", quantity: 25, termMonths: 24 }],
      startOn: "2027-01-01",
      note: null,
    });
  });
  it("is null while anything is wrong", () => {
    expect(toRequest({ ...filled, lines: [emptyLine("a")] }, options)).toBeNull();
  });
});
