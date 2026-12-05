import { describe, expect, it } from "vitest";
import { describeError } from "./error.filter.js";

class CustomSecretError extends Error {}

describe("describeError", () => {
  it("never includes the message", () => {
    const described = describeError(new Error("password=secret"), { logStacks: false });
    expect(JSON.stringify(described)).not.toContain("secret");
  });

  it("uses only allow-listed class names", () => {
    expect(describeError(new TypeError("x"), { logStacks: false }).errorType).toBe("TypeError");
    expect(describeError(new CustomSecretError("x"), { logStacks: false }).errorType).toBe("Error");
  });

  it("includes a PostgreSQL SQLSTATE only when well-formed", () => {
    const pgError = Object.assign(new Error("Key (email)=(a@b.c) already exists"), { code: "23505" });
    expect(describeError(pgError, { logStacks: false })).toEqual({ errorType: "Error", sqlState: "23505" });
    const odd = Object.assign(new Error("x"), { code: "token=abc" });
    expect(describeError(odd, { logStacks: false })).not.toHaveProperty("sqlState");
  });

  it("includes the stack only when asked (local development)", () => {
    expect(describeError(new Error("x"), { logStacks: false })).not.toHaveProperty("stack");
    expect(describeError(new Error("x"), { logStacks: true })).toHaveProperty("stack");
  });

  it("describes non-errors by type only", () => {
    expect(describeError("password=secret", { logStacks: false })).toEqual({ errorType: "string" });
  });
});
