import { expect, it } from "vitest";
import { initialsOf } from "./initials";

it("keeps multi-code-point initials intact", () => {
  expect(initialsOf("  👩🏽‍💻 e\u0301lodie  ")).toBe("👩🏽‍💻E\u0301");
});

it("uses the supplied locale when uppercasing initials", () => {
  expect(initialsOf("ipek yılmaz", "tr")).toBe("İY");
});
