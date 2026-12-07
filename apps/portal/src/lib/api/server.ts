import "server-only";
import { headers } from "next/headers";
import type { z } from "zod";
import { readJson, toApiResult, type ApiResult } from "./result";

/** Server-side base URL of the API (never sent to the browser). */
const API_URL = process.env.API_INTERNAL_URL ?? "http://localhost:3002";

/**
 * GET an API path on behalf of the signed-in user: forwards the request's
 * cookies (the Better Auth session cookie) and never caches.
 */
export async function apiGet<S extends z.ZodType>(path: string, schema: S): Promise<ApiResult<z.infer<S>>> {
  const cookie = (await headers()).get("cookie") ?? "";
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: { cookie, accept: "application/json" }, cache: "no-store" });
  } catch {
    return { kind: "unavailable" };
  }
  return toApiResult(res.status, await readJson(res), schema);
}
