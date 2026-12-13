import { describe, expect, it } from "vitest";
import { dirOf } from "./direction";
import { routing } from "./routing";

describe("dirOf", () => {
  it("is right to left for Arabic only", () => {
    const dirs = Object.fromEntries(routing.locales.map((l) => [l, dirOf(l)]));
    expect(dirs).toEqual({
      en: "ltr",
      ar: "rtl",
      de: "ltr",
      es: "ltr",
      fr: "ltr",
      hi: "ltr",
      pt: "ltr",
      vi: "ltr",
    });
  });
});
