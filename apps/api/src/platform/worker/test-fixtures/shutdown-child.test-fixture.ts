// Child process for worker-shutdown.integration.test.ts: an application whose
// close() waits for a handler that never finishes, as a hung consumer would.
// Prints "pool closed" only if close() got past the handler (it must not).
import { installShutdownDeadline } from "../worker-shutdown.js";

const timeoutMs = Number(process.argv[2]);
const handler = new Promise<void>(() => undefined); // never settles
const app = {
  async close() {
    await handler;
    console.log("pool closed");
  },
};
installShutdownDeadline(app, timeoutMs);
// Keep the event loop alive like a running worker, then announce readiness.
setInterval(() => undefined, 1_000);
console.log("ready");
