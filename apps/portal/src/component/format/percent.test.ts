import { describe, expect, it } from "vitest";
import { formatBasisPoints } from "./percent";

describe("formatBasisPoints", () => {
  it("formats whole and fractional percentages exactly", () => {
    expect(formatBasisPoints("en", 1250)).toBe("12.5%");
    expect(formatBasisPoints("en", 3333)).toBe("33.33%");
    expect(formatBasisPoints("en", 1)).toBe("0.01%");
    expect(formatBasisPoints("en", 0)).toBe("0%");
    expect(formatBasisPoints("en", 10_000)).toBe("100%");
  });
  it("follows the reader's locale", () => {
    // German separates the sign with a no-break space; 0.125 is exact in binary, so Intl's own output is the reference
    expect(formatBasisPoints("de", 1250)).toBe(
      new Intl.NumberFormat("de", { style: "percent", maximumFractionDigits: 2 }).format(0.125),
    );
    expect(formatBasisPoints("de", 1250)).toContain("12,5");
  });
});
