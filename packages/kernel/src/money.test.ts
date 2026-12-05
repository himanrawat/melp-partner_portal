import { describe, expect, it } from "vitest";
import { applyBasisPoints, basisPoints } from "./basis-points.js";
import {
  CurrencyMismatchError,
  add,
  allocate,
  compare,
  currencyCode,
  minorUnitDigits,
  money,
  subtract,
} from "./money.js";

const usd = (minor: bigint) => money(minor, "USD");

describe("money", () => {
  it("adds and subtracts in the same currency", () => {
    expect(add(usd(150n), usd(250n)).amountMinor).toBe(400n);
    expect(subtract(usd(150n), usd(250n)).amountMinor).toBe(-100n);
  });

  it("refuses to mix currencies", () => {
    expect(() => add(usd(1n), money(1n, "EUR"))).toThrow(CurrencyMismatchError);
  });

  it("rejects invalid currency codes", () => {
    expect(() => currencyCode("usd")).toThrow(RangeError);
  });

  it("compares amounts", () => {
    expect(compare(usd(1n), usd(2n))).toBe(-1);
    expect(compare(usd(2n), usd(2n))).toBe(0);
  });

  it("knows minor-unit digits from ISO 4217 data", () => {
    expect(minorUnitDigits(currencyCode("USD"))).toBe(2);
    expect(minorUnitDigits(currencyCode("JPY"))).toBe(0);
  });
});

describe("applyBasisPoints", () => {
  it("takes 25% of USD 100.00", () => {
    expect(applyBasisPoints(usd(10_000n), basisPoints(2_500), "half_up").amountMinor).toBe(2_500n);
  });

  it("rounds with the supplied mode: 15% of USD 0.25 is 3.75 cents", () => {
    expect(applyBasisPoints(usd(25n), basisPoints(1_500), "half_up").amountMinor).toBe(4n);
    expect(applyBasisPoints(usd(25n), basisPoints(1_500), "toward_zero").amountMinor).toBe(3n);
  });

  it("rejects fractional basis points", () => {
    expect(() => basisPoints(12.5)).toThrow(RangeError);
  });
});

describe("allocate", () => {
  it("never loses or invents a minor unit", () => {
    const parts = allocate(usd(100n), [1n, 1n, 1n]);
    expect(parts.map((p) => p.amountMinor)).toEqual([34n, 33n, 33n]);
  });

  it("splits a two-level pool by weight", () => {
    const parts = allocate(usd(1_001n), [3n, 1n]);
    expect(parts.map((p) => p.amountMinor)).toEqual([751n, 250n]);
  });

  it("skips zero weights when distributing leftovers", () => {
    const parts = allocate(usd(5n), [0n, 1n, 1n]);
    expect(parts.map((p) => p.amountMinor)).toEqual([0n, 3n, 2n]);
  });

  it("handles negative amounts", () => {
    const parts = allocate(usd(-100n), [1n, 1n, 1n]);
    expect(parts.reduce((s, p) => s + p.amountMinor, 0n)).toBe(-100n);
  });
});
