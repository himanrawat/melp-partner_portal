/** What the shutdown deadline needs from the Nest application. */
export interface Closable {
  close(): Promise<void>;
}

/**
 * On SIGTERM or SIGINT, closes the application (WorkerRuntime.stop: stop
 * claiming, finish the batch, wait for active jobs, then close Redis and the
 * pool) and exits 0. If that takes longer than timeoutMs, exits 1 without
 * closing anything else: pools are never closed under an active handler. The
 * job's lock expires and its receipt transaction commits or rolls back; another
 * worker retries it. The supervisor's grace period must exceed timeoutMs.
 */
export function installShutdownDeadline(
  app: Closable,
  timeoutMs: number,
  exit: (code: number) => void = (code) => process.exit(code),
): void {
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      setTimeout(() => {
        console.error(JSON.stringify({ level: "error", msg: "worker shutdown deadline passed; exiting" }));
        exit(1);
      }, timeoutMs).unref();
      void app.close().then(() => exit(0));
    });
  }
}
