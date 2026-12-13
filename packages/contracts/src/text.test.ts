import { describe, expect, it } from "vitest";
import { boundedText, characterCount } from "./text.js";

describe("boundedText", () => {
  it("counts user-perceived characters, not UTF-16 units", () => {
    expect(characterCount("👍🏽")).toBe(1);
    expect(characterCount("é")).toBe(1);
    const limit = boundedText(1, 3);
    expect(limit.safeParse("👍🏽👍🏽👍🏽").success).toBe(true);
    expect(limit.safeParse("abcd").success).toBe(false);
  });
  it("trims before counting and enforces the minimum", () => {
    expect(boundedText(1, 3).safeParse("   ").success).toBe(false);
    expect(boundedText(1, 3).parse("  ab  ")).toBe("ab");
  });
});
