import { randomBytes } from "node:crypto";

/** 18 random bytes: a 24-character temporary password, used once (ADR 0010). */
const TEMPORARY_PASSWORD_BYTES = 18;

/** A password for a new account that must be changed at first sign-in. */
export function newTemporaryPassword(): string {
  return randomBytes(TEMPORARY_PASSWORD_BYTES).toString("base64url");
}
