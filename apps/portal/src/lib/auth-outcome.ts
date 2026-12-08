/**
 * How the sign-in and sign-up forms read Better Auth's answers
 * (apps/api uses its email + password defaults):
 * sign-in: 401 INVALID_EMAIL_OR_PASSWORD; sign-up: 422 when the email exists,
 * 400 for an invalid email or a short password; both return 429 when Better
 * Auth's rate limit trips. A network error or 5xx means the API is
 * unavailable, never "wrong password".
 */
export type SignInOutcome = "ok" | "wrong-credentials" | "rate-limited" | "unavailable";
export type SignUpOutcome = "ok" | "exists" | "invalid" | "rate-limited" | "unavailable";

/** `null` status = the request never got an answer. */
export function signInOutcome(status: number | null): SignInOutcome {
  if (status === null || status >= 500) return "unavailable";
  if (status >= 200 && status < 300) return "ok";
  if (status === 429) return "rate-limited";
  return "wrong-credentials";
}

export function signUpOutcome(status: number | null): SignUpOutcome {
  if (status === null || status >= 500) return "unavailable";
  if (status >= 200 && status < 300) return "ok";
  if (status === 422) return "exists";
  if (status === 429) return "rate-limited";
  return "invalid";
}

/** POSTs JSON to a Better Auth route with the session cookie; returns the status or null. */
export async function postAuth(baseUrl: string, route: string, body: Record<string, string>): Promise<number | null> {
  try {
    const res = await fetch(`${baseUrl}/api/auth/${route}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.status;
  } catch {
    return null;
  }
}
