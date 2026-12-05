import { Logger } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { currentRequestContext } from "./request-context.js";

const logger = new Logger("http");

/**
 * One line per request: method, matched route template, status, duration
 * and request ID.
 *
 * The path logged is the route TEMPLATE (`/deals/:dealId`), never the real
 * URL: paths can carry tokens and IDs. `req.baseUrl` is not used either,
 * because Express fills it with the matched text, not the pattern. Bodies,
 * query strings and headers are never logged.
 */
export function accessLogMiddleware(req: Request, res: Response, next: NextFunction): void {
  const started = process.hrtime.bigint();
  const requestId = currentRequestContext()?.requestId;
  res.on("finish", () => {
    const route: unknown = req.route;
    const path =
      route && typeof route === "object" && "path" in route && typeof route.path === "string"
        ? route.path
        : "<unmatched>";
    logger.log({
      requestId,
      method: req.method,
      path,
      status: res.statusCode,
      durationMs: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
    });
  });
  next();
}
