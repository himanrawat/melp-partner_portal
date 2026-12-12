import { describe, expect, it } from "vitest";
import { regionFromLanguages } from "./country-region";

describe("regionFromLanguages", () => {
  it("maps the first language tag that names a country to its region", () => {
    expect(regionFromLanguages(["en-GB", "en"])).toBe("united-kingdom");
    expect(regionFromLanguages(["de-DE"])).toBe("europe");
    expect(regionFromLanguages(["ar-AE"])).toBe("middle-east-africa");
    expect(regionFromLanguages(["pt-BR"])).toBe("latin-america");
  });

  it("guesses nothing from a language alone or an unlisted country", () => {
    expect(regionFromLanguages(["en", "fr"])).toBeNull();
    expect(regionFromLanguages(["en-AQ"])).toBeNull();
    expect(regionFromLanguages(["not a tag", "hi-IN"])).toBe("india");
  });
});
