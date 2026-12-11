import { toDecimal } from "./money";

/** Basis points have four decimal places of a whole: 1% = 100 bps, 100% = 10 000 bps. */
const BPS_DIGITS = 4;

/**
 * A rate in basis points as a percentage in the reader's locale, exactly
 * (12.5% for 1250): the basis points become a decimal string, never a
 * floating-point fraction. Two decimals of a percent are all basis points hold.
 */
export function formatBasisPoints(locale: string, bps: number): string {
  const format = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  // safe assertion: the contract allows only integers from 0 to 10 000, so the string is digits and one point
  return format.format(toDecimal(String(bps), BPS_DIGITS) as Intl.StringNumericLiteral);
}
