import { describe, expect, it } from "vitest";
import { divideRounded, type RoundingMode } from "./rounding.js";

const cases: Array<[bigint, bigint, Record<RoundingMode, bigint>]> = [
  [25n, 10n, { half_up: 3n, half_even: 2n, toward_zero: 2n, away_from_zero: 3n }],
  [35n, 10n, { half_up: 4n, half_even: 4n, toward_zero: 3n, away_from_zero: 4n }],
  [-25n, 10n, { half_up: -3n, half_even: -2n, toward_zero: -2n, away_from_zero: -3n }],
  [21n, 10n, { half_up: 2n, half_even: 2n, toward_zero: 2n, away_from_zero: 3n }],
  [29n, 10n, { half_up: 3n, half_even: 3n, toward_zero: 2n, away_from_zero: 3n }],
  [30n, 10n, { half_up: 3n, half_even: 3n, toward_zero: 3n, away_from_zero: 3n }],
];

describe("divideRounded", () => {
  for (const [n, d, expected] of cases) {
    for (const [mode, value] of Object.entries(expected)) {
      it(`${n}/${d} with ${mode} is ${value}`, () => {
        expect(divideRounded(n, d, mode as RoundingMode)).toBe(value);
      });
    }
  }

  it("handles a negative denominator", () => {
    expect(divideRounded(25n, -10n, "half_up")).toBe(-3n);
  });

  it("rejects division by zero", () => {
    expect(() => divideRounded(1n, 0n, "half_up")).toThrow(RangeError);
  });
});
