import { describe, expect, it } from "vitest";
import { signInOutcome, signUpOutcome } from "./auth-outcome";

describe("signInOutcome", () => {
  it("reads Better Auth's answers", () => {
    expect(signInOutcome(200)).toBe("ok");
    expect(signInOutcome(401)).toBe("wrong-credentials");
    expect(signInOutcome(400)).toBe("wrong-credentials");
  });

  it("reports Better Auth's rate limit as such, not as a wrong password", () => {
    expect(signInOutcome(429)).toBe("rate-limited");
  });

  it("never reports an outage as a wrong password", () => {
    expect(signInOutcome(null)).toBe("unavailable");
    expect(signInOutcome(500)).toBe("unavailable");
    expect(signInOutcome(502)).toBe("unavailable");
  });
});

describe("signUpOutcome", () => {
  it("reads Better Auth's answers", () => {
    expect(signUpOutcome(200)).toBe("ok");
    expect(signUpOutcome(422)).toBe("exists");
    expect(signUpOutcome(400)).toBe("invalid");
    expect(signUpOutcome(429)).toBe("rate-limited");
    expect(signUpOutcome(null)).toBe("unavailable");
    expect(signUpOutcome(503)).toBe("unavailable");
  });
});
