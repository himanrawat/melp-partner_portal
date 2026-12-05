import { multiplyRatio, type Money } from "./money.js";
import type { RoundingMode } from "./rounding.js";

/** One hundredth of a percent. 25% = 2,500 bps. Always an integer. */
export type BasisPoints = number & { readonly __brand: "BasisPoints" };

export const BPS_PER_WHOLE = 10_000;

export function basisPoints(value: number): BasisPoints {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Basis points must be a whole number, got ${value}`);
  }
  return value as BasisPoints;
}

/** Applies a rate to an amount, rounding once with the rule-supplied mode. */
export function applyBasisPoints(amount: Money, rate: BasisPoints, mode: RoundingMode): Money {
  return multiplyRatio(amount, BigInt(rate), BigInt(BPS_PER_WHOLE), mode);
}
