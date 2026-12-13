import type { z } from "zod";
import { readJson, toApiResult, type ApiResult } from "./result";

/** Browser-side base URL of the API. */
export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002";

/**
 * One browser request with the session cookie; a caller always gets a result
 * and never a rejected promise. A network failure is `unavailable`. A body
 * that breaks off after the headers arrived is `unavailable` for a success
 * (the data is missing), but a refusal keeps its status (401, 403, 404…), so
 * a known denial is never mistaken for an outage.
 */
/**
 * Headers for every call, in the portal's chosen language (the root layout
 * sets `<html lang>` from the locale route), not the browser's default: text
 * the API returns for display (course titles, asset names, link
 * destinations…) then comes back in that language.
 */
export function requestHeaders(base: Readonly<Record<string, string>>, lang: string | null): Record<string, string> {
  return lang ? { ...base, "accept-language": lang } : { ...base };
}

const pageLanguage = () => (typeof document === "undefined" ? null : document.documentElement.lang || null);

async function request<S extends z.ZodType>(
  path: string,
  init: RequestInit & { headers: Record<string, string> },
  schema: S,
): Promise<ApiResult<z.infer<S>>> {
  let res: Response;
  try {
    res = await fetch(`${PUBLIC_API_URL}${path}`, {
      ...init,
      headers: requestHeaders(init.headers, pageLanguage()),
      credentials: "include",
    });
  } catch {
    return { kind: "unavailable" };
  }
  let body: unknown;
  try {
    body = await readJson(res);
  } catch {
    return res.ok ? { kind: "unavailable" } : toApiResult(res.status, undefined, schema);
  }
  return toApiResult(res.status, body, schema);
}

/** A browser call to the API with the session cookie. */
export function apiSend<S extends z.ZodType>(
  method: "POST" | "PUT" | "PATCH",
  path: string,
  body: unknown,
  schema: S,
): Promise<ApiResult<z.infer<S>>> {
  return request(
    path,
    {
      method,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body ?? {}),
    },
    schema,
  );
}

/** A browser read from the API with the session cookie, e.g. a filtered list. */
export function apiRead<S extends z.ZodType>(path: string, schema: S): Promise<ApiResult<z.infer<S>>> {
  return request(path, { headers: { accept: "application/json" } }, schema);
}
