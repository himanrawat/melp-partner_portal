import { ErrorResponseSchema, type ErrorCode } from "@melp/contracts";
import type { z } from "zod";

/**
 * What a page needs to know about an API call. "unavailable" covers network
 * failures, 5xx and responses that don't match the contract: the page must
 * show an outage, never "no access" or "nothing here".
 */
export type ApiResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "unauthenticated" }
  | { kind: "failed"; status: number; code: ErrorCode | null }
  | { kind: "unavailable" };

/** Maps a finished HTTP response (status + parsed JSON body, or undefined) to an ApiResult. */
export function toApiResult<S extends z.ZodType>(status: number, body: unknown, schema: S): ApiResult<z.infer<S>> {
  if (status === 401) return { kind: "unauthenticated" };
  if (status >= 500) return { kind: "unavailable" };
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    return parsed.success ? { kind: "ok", data: parsed.data } : { kind: "unavailable" };
  }
  const error = ErrorResponseSchema.safeParse(body);
  return { kind: "failed", status, code: error.success ? error.data.error.code : null };
}

/** Reads a JSON body; an empty or non-JSON body becomes undefined. */
export async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
