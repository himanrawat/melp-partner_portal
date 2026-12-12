import type { ErrorCode } from "@melp/contracts";

export interface ErrorDetail {
  readonly path: string;
  readonly message: string;
}

/**
 * An expected failure with a stable code from @melp/contracts.
 * Throw it (or a subclass) from use cases; the global filter turns it
 * into the standard error response. The message must be safe to show.
 */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: readonly ErrorDetail[],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const HTTP_STATUS_BY_CODE: Record<ErrorCode, number> = {
  validation_failed: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  company_has_account: 409,
  rule_not_found: 422,
  internal_error: 500,
};
