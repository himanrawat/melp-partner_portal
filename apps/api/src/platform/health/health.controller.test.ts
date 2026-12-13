import { describe, expect, it } from "vitest";
import type { Database } from "../database/database.js";
import { HealthController } from "./health.controller.js";
import type { ShutdownState } from "./shutdown-state.js";

const response = () => {
  const res = {
    statusCode: 200,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
  };
  return res;
};
const controller = (draining: boolean, databaseUp: boolean) =>
  new HealthController(
    { isDraining: draining } as ShutdownState,
    { ping: async () => databaseUp } as unknown as Database,
  );

describe("readiness", () => {
  it("is ready when not draining and the database answers", async () => {
    const res = response();
    expect(await controller(false, true).ready(res as never)).toEqual({ status: "ok", checks: { database: "ok" } });
    expect(res.statusCode).toBe(200);
  });

  it("is unavailable (503) when the database does not answer", async () => {
    const res = response();
    expect(await controller(false, false).ready(res as never)).toEqual({
      status: "unavailable",
      checks: { database: "unavailable" },
    });
    expect(res.statusCode).toBe(503);
  });

  it("is unavailable (503) while draining, without querying the database", async () => {
    const res = response();
    const draining = new HealthController(
      { isDraining: true } as ShutdownState,
      {
        ping: async () => {
          throw new Error("must not be called");
        },
      } as unknown as Database,
    );
    expect(await draining.ready(res as never)).toEqual({ status: "unavailable", checks: { shutdown: "unavailable" } });
    expect(res.statusCode).toBe(503);
  });
});
