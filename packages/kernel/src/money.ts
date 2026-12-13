import { divideRounded, type RoundingMode } from "./rounding.js";

/**
 * An exact amount of one currency, in integer minor units (for example cents).
 * Never use JavaScript `number` arithmetic for money.
 */
export interface Money {
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
}

/** ISO 4217 alphabetic code, such as "USD". */
export type CurrencyCode = string & { readonly __brand: "CurrencyCode" };

const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export function currencyCode(value: string): CurrencyCode {
  if (!CURRENCY_PATTERN.test(value)) {
    throw new RangeError(`Not an ISO 4217 currency code: ${value}`);
  }
  return value as CurrencyCode;
}

export function money(amountMinor: bigint, currency: CurrencyCode | string): Money {
  return Object.freeze({ amountMinor, currency: currencyCode(currency) });
}

export class CurrencyMismatchError extends Error {
  constructor(a: CurrencyCode, b: CurrencyCode) {
    super(`Cannot combine ${a} with ${b}; convert explicitly under the FX policy first`);
    this.name = "CurrencyMismatchError";
  }
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) throw new CurrencyMismatchError(a.currency, b.currency);
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

export function negate(a: Money): Money {
  return money(-a.amountMinor, a.currency);
}

export function compare(a: Money, b: Money): -1 | 0 | 1 {
  assertSameCurrency(a, b);
  if (a.amountMinor < b.amountMinor) return -1;
  if (a.amountMinor > b.amountMinor) return 1;
  return 0;
}

export function isZero(a: Money): boolean {
  return a.amountMinor === 0n;
}

/** Multiplies by an integer ratio and rounds once, with the given mode. */
export function multiplyRatio(a: Money, numerator: bigint, denominator: bigint, mode: RoundingMode): Money {
  return money(divideRounded(a.amountMinor * numerator, denominator, mode), a.currency);
}

/**
 * Splits an amount into parts proportional to the given weights, with no
 * minor unit lost or invented. Leftover units go to the earliest parts.
 * Use for distributor pools and any other split that must add up exactly.
 */
export function allocate(a: Money, weights: readonly bigint[]): Money[] {
  if (weights.length === 0) throw new RangeError("allocate needs at least one weight");
  if (weights.some((w) => w < 0n)) throw new RangeError("Weights must not be negative");
  const total = weights.reduce((sum, w) => sum + w, 0n);
  if (total === 0n) throw new RangeError("Weights must not all be zero");

  const parts = weights.map((w) => (a.amountMinor * w) / total); // truncates toward zero
  let remainder = a.amountMinor - parts.reduce((sum, p) => sum + p, 0n);
  const step = remainder < 0n ? -1n : 1n;
  for (let i = 0; remainder !== 0n; i = (i + 1) % parts.length) {
    if (weights[i] === 0n) continue;
    parts[i] = (parts[i] ?? 0n) + step;
    remainder -= step;
  }
  return parts.map((p) => money(p, a.currency));
}

/** Number of minor-unit digits for a currency, from the runtime's ISO 4217 data. */
export function minorUnitDigits(currency: CurrencyCode): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}
