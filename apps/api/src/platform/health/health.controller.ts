import { Controller, Get, HttpCode, Res } from "@nestjs/common";
import type { HealthResponse } from "@melp/contracts";
import type { Response } from "express";
import { ShutdownState } from "./shutdown-state.js";

/**
 * live:  the process is running (restart it if this fails).
 * ready: this instance should receive traffic. Dependency checks such as
 *        the database are added here as they are introduced.
 */
@Controller("health")
export class HealthController {
  constructor(private readonly shutdown: ShutdownState) {}

  @Get("live")
  @HttpCode(200)
  live(): HealthResponse {
    return { status: "ok", checks: {} };
  }

  @Get("ready")
  ready(@Res({ passthrough: true }) res: Response): HealthResponse {
    if (this.shutdown.isDraining) {
      res.status(503);
      return { status: "unavailable", checks: { shutdown: "unavailable" } };
    }
    return { status: "ok", checks: {} };
  }
}
