import type { z } from "zod";
import { readJson, toApiResult, type ApiResult } from "./result";

/** Browser-side base URL of the API. */
export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002";

/** A browser call to the API with the session cookie. */
export async function apiSend<S extends z.ZodType>(
  method: "POST" | "PUT",
  path: string,
  body: unknown,
  schema: S,
): Promise<ApiResult<z.infer<S>>> {
  let res: Response;
  try {
    res = await fetch(`${PUBLIC_API_URL}${path}`, {
      method,
      credentials: "include",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    return { kind: "unavailable" };
  }
  return toApiResult(res.status, await readJson(res), schema);
}
