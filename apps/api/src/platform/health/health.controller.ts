import { Controller, Get, HttpCode, Res } from "@nestjs/common";
import type { HealthResponse } from "@melp/contracts";
import type { Response } from "express";
import { Public } from "../auth/public.decorator.js";
import { Database } from "../database/database.js";
import { ShutdownState } from "./shutdown-state.js";

/** A readiness probe must answer fast; a slower database counts as unavailable. */
const DATABASE_PING_TIMEOUT_MS = 2_000;

/**
 * live:  the process is running (restart it if this fails). No dependency
 *        checks: a database outage must not restart healthy processes.
 * ready: this instance should receive traffic: not draining, and the
 *        database answers.
 */
@Public()
@Controller("health")
export class HealthController {
  constructor(
    private readonly shutdown: ShutdownState,
    private readonly database: Database,
  ) {}

  @Get("live")
  @HttpCode(200)
  live(): HealthResponse {
    return { status: "ok", checks: {} };
  }

  @Get("ready")
  async ready(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    if (this.shutdown.isDraining) {
      res.status(503);
      return { status: "unavailable", checks: { shutdown: "unavailable" } };
    }
    const database = (await this.database.ping(DATABASE_PING_TIMEOUT_MS)) ? "ok" : "unavailable";
    if (database !== "ok") res.status(503);
    return { status: database, checks: { database } };
  }
}
