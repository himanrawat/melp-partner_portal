import "server-only";
import { headers } from "next/headers";
import type { z } from "zod";
import { readJson, toApiResult, type ApiResult } from "./result";
import { requestWorkspace, WORKSPACE_HEADER } from "../workspace-request";

/** Server-side base URL of the API (never sent to the browser). */
const API_URL = process.env.API_INTERNAL_URL ?? "http://localhost:3002";

/**
 * GET an API path on behalf of the signed-in user: forwards the request's
 * cookies (the Better Auth session cookie) and, on an organization subdomain,
 * that organization's label; never caches.
 */
export async function apiGet<S extends z.ZodType>(path: string, schema: S): Promise<ApiResult<z.infer<S>>> {
  const cookie = (await headers()).get("cookie") ?? "";
  const forwarded: Record<string, string> = { cookie, accept: "application/json" };
  const workspace = await requestWorkspace();
  if (workspace?.slug) forwarded[WORKSPACE_HEADER] = workspace.slug;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: forwarded, cache: "no-store" });
  } catch {
    return { kind: "unavailable" };
  }
  return toApiResult(res.status, await readJson(res), schema);
}
