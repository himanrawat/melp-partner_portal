import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import type { ErrorCode, ErrorResponse } from "@melp/contracts";
import type { Response } from "express";
import { currentRequestContext } from "../observability/request-context.js";
import { ApiError, HTTP_STATUS_BY_CODE } from "./api-error.js";

const CODE_BY_HTTP_STATUS: Record<number, ErrorCode> = {
  400: "validation_failed",
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
};

/** Error class names safe to log. An error's own `name` can be set to anything. */
const LOGGABLE_ERROR_TYPES = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "DatabaseError",
  "DrizzleQueryError",
]);
const SQLSTATE = /^[0-9A-Z]{5}$/;

export interface ErrorFilterOptions {
  /**
   * Log full stack traces. Only for local development: messages and stacks
   * can contain secrets and personal data. Production stacks go to the
   * error tracker, which scrubs them (ARCHITECTURE.md §14).
   */
  readonly logStacks: boolean;
}

/** What is logged for an unexpected error. Never the message. */
export function describeError(exception: unknown, options: ErrorFilterOptions): Record<string, unknown> {
  if (!(exception instanceof Error)) return { errorType: typeof exception };
  const className = exception.constructor.name;
  // Drizzle wraps the driver's error and keeps it in `cause`, with the SQLSTATE.
  const cause: unknown = (exception as { cause?: unknown }).cause;
  const code: unknown =
    (exception as { code?: unknown }).code ?? (cause instanceof Error ? (cause as { code?: unknown }).code : undefined);
  return {
    errorType: LOGGABLE_ERROR_TYPES.has(className) ? className : "Error",
    ...(typeof code === "string" && SQLSTATE.test(code) ? { sqlState: code } : {}),
    // A DrizzleQueryError's message, and so its stack, holds the SQL and its
    // parameters: never log it, even in development.
    ...(options.logStacks && className !== "DrizzleQueryError" ? { stack: exception.stack } : {}),
  };
}

/**
 * Turns every thrown error into the standard ErrorResponse body.
 * Unexpected errors get a generic message: stack traces and database
 * errors never reach the client, and their messages never reach the logs.
 */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  constructor(private readonly options: ErrorFilterOptions) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const requestId = currentRequestContext()?.requestId ?? "unknown";
    const { status, body } = this.toResponse(exception, requestId);
    if (status >= 500) {
      this.logger.error({ msg: "Unhandled request failure", requestId, ...describeError(exception, this.options) });
    }
    res.status(status).json(body);
  }

  private toResponse(exception: unknown, requestId: string): { status: number; body: ErrorResponse } {
    if (exception instanceof ApiError) {
      return {
        status: HTTP_STATUS_BY_CODE[exception.code],
        body: {
          error: {
            code: exception.code,
            message: exception.message,
            ...(exception.details ? { details: [...exception.details] } : {}),
            requestId,
          },
        },
      };
    }
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const status = exception.getStatus();
      const code = CODE_BY_HTTP_STATUS[status] ?? "validation_failed";
      return { status, body: { error: { code, message: exception.message, requestId } } };
    }
    return {
      status: 500,
      body: { error: { code: "internal_error", message: "Something went wrong.", requestId } },
    };
  }
}
