import { describe, expect, it } from "vitest";
import type { WorkerProgress } from "../outbox/signals.js";
import { renderWorkerMetrics } from "./worker-metrics.js";

const progress: WorkerProgress = {
  computedAt: "2026-12-08T00:00:00.000Z",
  heartbeatAgeMs: { relay: 12, repair: null },
  outbox: { dueCount: 3, oldestDueAgeSeconds: 4, blockedCount: 1 },
  receipts: {
    awaiting: 2,
    oldestAwaitingAgeSeconds: null,
    unregisteredAwaiting: 0,
    consumerBlocked: 0,
    oldestConsumerBlockedAgeSeconds: null,
  },
  counters: { enqueueFailures: 1, staleOutcomes: 0, repairEnqueued: 2, repairErrors: 0 },
  queues: { ledger: { waiting: 0, active: 0, delayed: 0, failed: 2 }, other: "unavailable" },
};

describe("renderWorkerMetrics", () => {
  it("exports worker progress as numeric, payload-free samples", () => {
    const output = renderWorkerMetrics(progress);
    expect(output).toContain("melp_outbox_due 3\n");
    expect(output).toContain("melp_worker_queue_unavailable 1\n");
    expect(output).toContain("melp_worker_queue_failed_jobs 2\n");
    expect(output).not.toContain("melp_worker_repair_heartbeat_age_ms");
    expect(output).not.toContain("ledger");
    expect(output).not.toContain("2026-12-08");
  });
});
