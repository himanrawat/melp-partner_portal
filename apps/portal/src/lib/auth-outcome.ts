import { ACCOUNT_CLOSED, ErrorResponseSchema } from "@melp/contracts";
import { z } from "zod";

/**
 * How the sign-in, sign-up and change-password forms read the API's answers
 * (ADR 0008, ADR 0010):
 *  - sign-in (Better Auth): 401 wrong email or password; 403 `ACCOUNT_CLOSED`
 *    for a declined account.
 *  - sign-up (`POST /sign-up`): 409 `company_has_account` when the work-email
 *    domain already has an organization, 409 `conflict` when the email exists,
 *    400 for invalid details.
 *  - change password (`POST /me/password`): 400 with `currentPassword` when
 *    the current password is wrong, 401 when the session has ended.
 * Any of them returns 429 when a rate limit trips. A network error or 5xx
 * means the API is unavailable, never "wrong password".
 */
export type AuthAnswer = Readonly<{
  /** `null` = the request never got an answer. */
  status: number | null;
  /** The API's error code, or Better Auth's own `code`, when the body had one. */
  code: string | null;
  /** The first field the API flagged, for validation errors. */
  field: string | null;
}>;

export type SignInOutcome = "ok" | "wrong-credentials" | "closed" | "rate-limited" | "unavailable";
export type SignUpOutcome = "ok" | "exists" | "company-has-account" | "invalid" | "rate-limited" | "unavailable";
export type ChangePasswordOutcome = "ok" | "wrong-password" | "invalid" | "signed-out" | "rate-limited" | "unavailable";

const NO_ANSWER: AuthAnswer = { status: null, code: null, field: null };

/** Better Auth answers its own routes with `{ code, message }`. */
const BetterAuthErrorSchema = z.object({ code: z.string() });

function isSuccess(status: number): boolean {
  return status >= 200 && status < 300;
}

/** Outages and rate limits read the same for every form; null for anything else. */
function commonOutcome(answer: AuthAnswer): "ok" | "rate-limited" | "unavailable" | null {
  if (answer.status === null || answer.status >= 500) return "unavailable";
  if (isSuccess(answer.status)) return "ok";
  if (answer.status === 429) return "rate-limited";
  return null;
}

export function signInOutcome(answer: AuthAnswer): SignInOutcome {
  const common = commonOutcome(answer);
  if (common) return common;
  if (answer.status === 403 && answer.code === ACCOUNT_CLOSED) return "closed";
  return "wrong-credentials";
}

export function signUpOutcome(answer: AuthAnswer): SignUpOutcome {
  const common = commonOutcome(answer);
  if (common) return common;
  if (answer.code === "company_has_account") return "company-has-account";
  if (answer.status === 409) return "exists";
  return "invalid";
}

export function changePasswordOutcome(answer: AuthAnswer): ChangePasswordOutcome {
  const common = commonOutcome(answer);
  if (common) return common;
  if (answer.status === 401) return "signed-out";
  if (answer.field === "currentPassword") return "wrong-password";
  return "invalid";
}

/** Reads the error code and first flagged field from either error shape. */
export function readAnswer(status: number, body: unknown): AuthAnswer {
  const api = ErrorResponseSchema.safeParse(body);
  if (api.success) {
    return { status, code: api.data.error.code, field: api.data.error.details?.at(0)?.path ?? null };
  }
  const betterAuth = BetterAuthErrorSchema.safeParse(body);
  return { status, code: betterAuth.success ? betterAuth.data.code : null, field: null };
}

async function bodyOf(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

/** POSTs JSON to the API with the session cookie; never rejects. */
export async function postAuth(url: string, body: Readonly<Record<string, string>>): Promise<AuthAnswer> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return NO_ANSWER;
  }
  if (isSuccess(res.status)) return { status: res.status, code: null, field: null };
  return readAnswer(res.status, await bodyOf(res));
}
