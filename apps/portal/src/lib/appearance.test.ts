import { describe, expect, it } from "vitest";
import { paletteFrom, preferenceCookie, themeFrom } from "./appearance";

describe("appearance", () => {
  it("reads known values and falls back to light and mono", () => {
    expect(themeFrom("dark")).toBe("dark");
    expect(themeFrom(undefined)).toBe("light");
    expect(themeFrom("purple")).toBe("light");
    expect(paletteFrom("sage")).toBe("sage");
    expect(paletteFrom("")).toBe("mono");
  });

  it("writes a site-wide, long-lived cookie", () => {
    expect(preferenceCookie("melp-theme", "dark")).toBe("melp-theme=dark; path=/; max-age=31536000; samesite=lax");
  });
});
