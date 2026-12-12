import { describe, expect, it } from "vitest";
import { formatMoney, formatMoneyCompact, toDecimal } from "./money";

describe("toDecimal", () => {
  it("places the decimal point by the currency's minor digits", () => {
    expect(toDecimal("12345", 2)).toBe("123.45");
    expect(toDecimal("5", 2)).toBe("0.05");
    expect(toDecimal("0", 2)).toBe("0.00");
    expect(toDecimal("1234", 0)).toBe("1234");
    expect(toDecimal("1", 3)).toBe("0.001");
  });
});

describe("formatMoney", () => {
  it("formats exactly in the reader's locale", () => {
    expect(formatMoney("en", { amountMinor: "123456", currency: "USD" })).toBe("$1,234.56");
    expect(formatMoney("en", { amountMinor: "1500", currency: "JPY" })).toBe("¥1,500");
  });
  it("keeps the sign of a correction", () => {
    expect(formatMoney("en", { amountMinor: "-2500", currency: "USD" })).toBe("-$25.00");
    expect(formatMoney("en", { amountMinor: "-5", currency: "USD" })).toBe("-$0.05");
  });
  it("keeps amounts beyond a JavaScript number's exact range", () => {
    expect(formatMoney("en", { amountMinor: "900719925474099312", currency: "USD" })).toBe("$9,007,199,254,740,993.12");
  });
});

describe("formatMoneyCompact", () => {
  it("shortens large amounts in the reader's locale", () => {
    expect(formatMoneyCompact("en-US", { amountMinor: "1250000", currency: "USD" })).toBe("$12.5K");
    expect(formatMoneyCompact("en-US", { amountMinor: "4200", currency: "USD" })).toBe("$42");
  });
});
