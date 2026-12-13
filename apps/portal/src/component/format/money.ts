import type { Money, SignedMoney } from "@melp/contracts/draft";

/**
 * The currency's minor-unit digits (2 for USD, 0 for JPY, 3 for BHD), as
 * ECMA-402 takes them from ISO 4217.
 */
function minorDigits(currency: string): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 0;
}

/**
 * Integer minor units as an exact decimal string ("12345", 2 → "123.45"),
 * with no floating-point arithmetic, so no amount is rounded.
 */
export function toDecimal(amountMinor: string, digits: number): string {
  if (digits === 0) return amountMinor;
  const padded = amountMinor.padStart(digits + 1, "0");
  const cut = padded.length - digits;
  return `${padded.slice(0, cut)}.${padded.slice(cut)}`;
}

/**
 * An amount in the reader's locale and the amount's own currency, exactly.
 * A negative amount (a ledger correction) keeps its sign as the locale writes it.
 */
export function formatMoney(locale: string, money: Money | SignedMoney): string {
  const digits = minorDigits(money.currency);
  const format = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: money.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  const negative = money.amountMinor.startsWith("-");
  const magnitude = toDecimal(negative ? money.amountMinor.slice(1) : money.amountMinor, digits);
  /*
   * A decimal string is formatted exactly (Intl.NumberFormat v3, ES2023),
   * never through a JavaScript number. The assertion is safe: the contract
   * allows only digits (and a leading minus) in amountMinor, and toDecimal adds one point.
   */
  const exact = negative ? `-${magnitude}` : magnitude;
  return format.format(exact as Intl.StringNumericLiteral);
}

/**
 * An amount in short form ("$12K", "₹1.2L"), for chart labels and key
 * figures where the exact amount is one step away. It goes through a
 * JavaScript number, which is fine: the compact form is rounded on purpose.
 */
export function formatMoneyCompact(locale: string, money: Money): string {
  const format = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: money.currency,
    notation: "compact",
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
  return format.format(Number(toDecimal(money.amountMinor, minorDigits(money.currency))));
}
