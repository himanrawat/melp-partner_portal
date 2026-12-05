import { describe, expect, it } from "vitest";
import { ErrorResponseSchema } from "./errors.js";

describe("ErrorResponseSchema", () => {
  it("accepts a well-formed error", () => {
    const body = { error: { code: "forbidden", message: "Not allowed", requestId: "r1" } };
    expect(ErrorResponseSchema.parse(body)).toEqual(body);
  });

  it("rejects an unknown error code", () => {
    const body = { error: { code: "oops", message: "x", requestId: "r1" } };
    expect(ErrorResponseSchema.safeParse(body).success).toBe(false);
  });
});
