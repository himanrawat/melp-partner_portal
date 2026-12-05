/**
 * Rounding operations for integer division.
 *
 * Which mode applies to a calculation is NOT decided here: the approved
 * rounding rule supplies it (docs/ARCHITECTURE.md §7.1). This file only
 * implements the supported modes so that every calculation rounds the same way.
 */
export const ROUNDING_MODES = [
  "half_up", // ties go away from zero: 2.5 -> 3, -2.5 -> -3
  "half_even", // ties go to the even neighbour: 2.5 -> 2, 3.5 -> 4
  "toward_zero", // truncate: 2.9 -> 2, -2.9 -> -2
  "away_from_zero", // 2.1 -> 3, -2.1 -> -3
] as const;

export type RoundingMode = (typeof ROUNDING_MODES)[number];

export function isRoundingMode(value: unknown): value is RoundingMode {
  return typeof value === "string" && (ROUNDING_MODES as readonly string[]).includes(value);
}

const abs = (n: bigint): bigint => (n < 0n ? -n : n);

/** Divides two integers and rounds the quotient with the given mode. */
export function divideRounded(numerator: bigint, denominator: bigint, mode: RoundingMode): bigint {
  if (denominator === 0n) {
    throw new RangeError("Division by zero");
  }
  const negative = numerator < 0n !== denominator < 0n;
  const n = abs(numerator);
  const d = abs(denominator);
  const quotient = n / d; // BigInt division truncates toward zero
  const remainder = n % d;

  let magnitude = quotient;
  if (remainder !== 0n) {
    const twiceRemainder = remainder * 2n;
    switch (mode) {
      case "toward_zero":
        break;
      case "away_from_zero":
        magnitude += 1n;
        break;
      case "half_up":
        if (twiceRemainder >= d) magnitude += 1n;
        break;
      case "half_even":
        if (twiceRemainder > d || (twiceRemainder === d && quotient % 2n === 1n)) magnitude += 1n;
        break;
    }
  }
  return negative ? -magnitude : magnitude;
}
