/** The PostgreSQL error under a Drizzle wrapper (`cause`), if any. */
export function pgError(error: unknown): { code: string; constraint?: string; message: string } | null {
  let current: unknown = error;
  for (let depth = 0; depth < 3 && current; depth += 1) {
    const e = current as { code?: unknown; constraint?: unknown; message?: unknown; cause?: unknown };
    if (typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) {
      return {
        code: e.code,
        constraint: typeof e.constraint === "string" ? e.constraint : undefined,
        message: typeof e.message === "string" ? e.message : "",
      };
    }
    current = e.cause;
  }
  return null;
}

/** check_violation (23514), exclusion_violation (23P01) or a guard trigger's integrity_constraint_violation (23000). */
export function isRuleViolation(error: unknown, constraint?: string): boolean {
  const e = pgError(error);
  if (!e || !["23514", "23P01", "23000"].includes(e.code)) return false;
  return constraint === undefined || e.constraint === constraint;
}
