import "server-only";
import { ErrorResponseSchema } from "@melp/contracts";
import type { z } from "zod";

/**
 * Calls the Melp staff API (/staff/*) from this app's server with the bearer
 * token, the way Melp's real admin app will (docs/STAFF_API.md). The token
 * never reaches the browser.
 */
const API_URL = process.env.MELP_API_URL ?? "http://localhost:3002";

export type StaffResult<T> = { ok: true; data: T } | { ok: false; message: string };

type CallOptions = Readonly<{ method?: "GET" | "POST" | "PATCH"; body?: unknown }>;

/** With a schema the response is validated against the contract; without one only success counts (204). */
export function staffCall<S extends z.ZodType>(
  path: string,
  options: CallOptions & Readonly<{ schema: S }>,
): Promise<StaffResult<z.infer<S>>>;
export function staffCall(path: string, options?: CallOptions): Promise<StaffResult<undefined>>;
export async function staffCall(
  path: string,
  options: CallOptions & Readonly<{ schema?: z.ZodType }> = {},
): Promise<StaffResult<unknown>> {
  const token = process.env.MELP_STAFF_API_TOKEN;
  if (!token) return { ok: false, message: "MELP_STAFF_API_TOKEN is not set for melp-admin-test (see .env.example)." };
  const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: "application/json" };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
    });
  } catch {
    return { ok: false, message: `The API at ${API_URL} is not reachable.` };
  }
  const text = await res.text();
  const json: unknown = text ? JSON.parse(text) : undefined;
  if (!res.ok) return { ok: false, message: errorMessage(res.status, json) };
  if (!options.schema) return { ok: true, data: undefined };
  const parsed = options.schema.safeParse(json);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, message: "The API's response does not match the contract." };
}

function errorMessage(status: number, body: unknown): string {
  const parsed = ErrorResponseSchema.safeParse(body);
  if (!parsed.success) return `HTTP ${status}`;
  const { code, message, details } = parsed.data.error;
  const fields = details?.map((d) => `${d.path}: ${d.message}`).join("; ");
  return fields ? `${status} ${code}: ${message} (${fields})` : `${status} ${code}: ${message}`;
}
