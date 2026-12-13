import type { WorkerProgress } from "../outbox/signals.js";

/** Internal scrape format. Names and values are fixed; no event IDs or payloads. */
export function renderWorkerMetrics(progress: WorkerProgress): string {
  const samples: [string, number | null][] = [
    ["melp_worker_relay_heartbeat_age_ms", progress.heartbeatAgeMs.relay],
    ["melp_worker_repair_heartbeat_age_ms", progress.heartbeatAgeMs.repair],
    ["melp_outbox_due", progress.outbox.dueCount],
    ["melp_outbox_oldest_due_age_seconds", progress.outbox.oldestDueAgeSeconds],
    ["melp_outbox_blocked", progress.outbox.blockedCount],
    ["melp_outbox_receipts_awaiting", progress.receipts.awaiting],
    ["melp_outbox_oldest_receipt_age_seconds", progress.receipts.oldestAwaitingAgeSeconds],
    ["melp_outbox_unregistered_receipts", progress.receipts.unregisteredAwaiting],
    ["melp_outbox_consumer_blocked", progress.receipts.consumerBlocked],
    ["melp_outbox_oldest_consumer_block_age_seconds", progress.receipts.oldestConsumerBlockedAgeSeconds],
    ["melp_outbox_enqueue_failures_total", progress.counters.enqueueFailures],
    ["melp_outbox_stale_outcomes_total", progress.counters.staleOutcomes],
    ["melp_outbox_repair_enqueued_total", progress.counters.repairEnqueued],
    ["melp_outbox_repair_errors_total", progress.counters.repairErrors],
    ["melp_worker_queue_unavailable", Object.values(progress.queues).filter((queue) => queue === "unavailable").length],
    [
      "melp_worker_queue_failed_jobs",
      Object.values(progress.queues).reduce((sum, queue) => sum + (queue === "unavailable" ? 0 : queue.failed), 0),
    ],
  ];
  return samples
    .filter((sample): sample is [string, number] => sample[1] !== null && Number.isFinite(sample[1]))
    .map(([name, value]) => `# TYPE ${name} ${name.endsWith("_total") ? "counter" : "gauge"}\n${name} ${value}\n`)
    .join("");
}
