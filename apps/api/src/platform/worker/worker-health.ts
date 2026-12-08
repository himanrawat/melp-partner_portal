import { createServer, type Server } from "node:http";
import type { WorkerProgress } from "../outbox/signals.js";
import { renderWorkerMetrics } from "./worker-metrics.js";

export interface WorkerHealthChecks {
  /** True while the relay loop's heartbeat is fresh. */
  live(): boolean;
  /** PostgreSQL and Redis answer, and the worker is not shutting down. */
  ready(): Promise<{ ok: boolean; checks: Record<string, "ok" | "unavailable"> }>;
  progress(): Promise<WorkerProgress>;
}

/**
 * The worker's internal health endpoint (ADR 0006). Plain node:http: the
 * worker has no public HTTP. Infrastructure must not expose this port.
 *   GET /health/live      200 while the relay loop runs (restart on failure)
 *   GET /health/ready     200 when PostgreSQL and Redis answer
 *   GET /health/progress  counts and ages, never ids, payloads or messages
 *   GET /metrics          internal scrape of those counts and ages
 */
export function createWorkerHealthServer(checks: WorkerHealthChecks): Server {
  return createServer((req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(body));
    };
    if (req.method !== "GET") return send(405, { status: "method_not_allowed" });
    const path = (req.url ?? "").split("?")[0];
    const respond = async () => {
      switch (path) {
        case "/health/live": {
          const ok = checks.live();
          return send(ok ? 200 : 503, { status: ok ? "ok" : "unavailable", checks: {} });
        }
        case "/health/ready": {
          const { ok, checks: detail } = await checks.ready();
          return send(ok ? 200 : 503, { status: ok ? "ok" : "unavailable", checks: detail });
        }
        case "/health/progress":
          return send(200, await checks.progress());
        case "/metrics": {
          const body = renderWorkerMetrics(await checks.progress());
          res.writeHead(200, { "content-type": "text/plain; version=0.0.4", "cache-control": "no-store" });
          res.end(body);
          return;
        }
        default:
          return send(404, { status: "not_found" });
      }
    };
    respond().catch(() => send(503, { status: "unavailable", checks: {} }));
  });
}
