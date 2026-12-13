import { describe, expect, it } from "vitest";
import { changePasswordOutcome, readAnswer, signInOutcome, signUpOutcome, type AuthAnswer } from "./auth-outcome";

const answer = (status: number | null, code: string | null = null, field: string | null = null): AuthAnswer => ({
  status,
  code,
  field,
});
const apiError = (code: string, path?: string) => ({
  error: { code, message: "…", requestId: "req-1", ...(path ? { details: [{ path, message: "…" }] } : {}) },
});

describe("signInOutcome", () => {
  it("reads Better Auth's answers", () => {
    expect(signInOutcome(answer(200))).toBe("ok");
    expect(signInOutcome(answer(401))).toBe("wrong-credentials");
    expect(signInOutcome(answer(400))).toBe("wrong-credentials");
  });

  it("tells a closed account apart from a wrong password", () => {
    expect(signInOutcome(answer(403, "ACCOUNT_CLOSED"))).toBe("closed");
    expect(signInOutcome(answer(403, "SOMETHING_ELSE"))).toBe("wrong-credentials");
  });

  it("reports Better Auth's rate limit as such, not as a wrong password", () => {
    expect(signInOutcome(answer(429))).toBe("rate-limited");
  });

  it("never reports an outage as a wrong password", () => {
    expect(signInOutcome(answer(null))).toBe("unavailable");
    expect(signInOutcome(answer(500))).toBe("unavailable");
    expect(signInOutcome(answer(502))).toBe("unavailable");
  });
});

describe("signUpOutcome", () => {
  it("reads the API's answers", () => {
    expect(signUpOutcome(answer(200))).toBe("ok");
    expect(signUpOutcome(answer(409, "conflict", "email"))).toBe("exists");
    expect(signUpOutcome(answer(409, "company_has_account", "email"))).toBe("company-has-account");
    expect(signUpOutcome(answer(400, "validation_failed", "password"))).toBe("invalid");
    expect(signUpOutcome(answer(429))).toBe("rate-limited");
    expect(signUpOutcome(answer(null))).toBe("unavailable");
    expect(signUpOutcome(answer(503))).toBe("unavailable");
  });
});

describe("changePasswordOutcome", () => {
  it("reads the API's answers", () => {
    expect(changePasswordOutcome(answer(204))).toBe("ok");
    expect(changePasswordOutcome(answer(400, "validation_failed", "currentPassword"))).toBe("wrong-password");
    expect(changePasswordOutcome(answer(400, "validation_failed", "newPassword"))).toBe("invalid");
    expect(changePasswordOutcome(answer(401, "unauthenticated"))).toBe("signed-out");
    expect(changePasswordOutcome(answer(null))).toBe("unavailable");
  });
});

describe("readAnswer", () => {
  it("reads the API's error envelope", () => {
    expect(readAnswer(409, apiError("company_has_account", "email"))).toEqual(
      answer(409, "company_has_account", "email"),
    );
    expect(readAnswer(403, apiError("forbidden"))).toEqual(answer(403, "forbidden"));
  });

  it("reads Better Auth's error body", () => {
    expect(readAnswer(403, { code: "ACCOUNT_CLOSED", message: "This account was closed." })).toEqual(
      answer(403, "ACCOUNT_CLOSED"),
    );
  });

  it("keeps the status when the body is missing or unknown", () => {
    expect(readAnswer(400, undefined)).toEqual(answer(400));
    expect(readAnswer(400, { nope: true })).toEqual(answer(400));
  });
});
