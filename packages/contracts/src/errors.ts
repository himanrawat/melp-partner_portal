import { z } from "zod";

/**
 * Error codes clients can rely on. Add codes freely; never rename or remove
 * one without a deprecation cycle, because a rolled-back frontend may still
 * check for it.
 */
export const ERROR_CODES = [
  "validation_failed",
  "unauthenticated",
  "forbidden",
  "not_found",
  "conflict",
  /** Sign-up: the work-email domain already belongs to an organization (docs/PARTNER_ACCESS_PLAN.md). */
  "company_has_account",
  "rule_not_found",
  "internal_error",
] as const;

export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/** The body of every non-2xx API response. */
export const ErrorResponseSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    /** Safe, human-readable summary. Never contains stack traces or SQL. */
    message: z.string(),
    /** Field-level problems, for validation_failed. */
    details: z
      .array(z.object({ path: z.string(), message: z.string() }))
      .optional(),
    /** Quote this when contacting support. */
    requestId: z.string(),
  }),
});
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
