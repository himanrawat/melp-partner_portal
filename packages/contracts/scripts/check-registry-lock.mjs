// CI: the registry lock on this branch must keep every pair of the lock on
// main, with the same consumers (ADR 0006, amendment). Run after the build.
// Usage: node scripts/check-registry-lock.mjs <baseline.json> <current.json>
import { readFileSync } from "node:fs";
import { lockViolations } from "../dist/outbox-registry-lock.js";

const [baselinePath, currentPath] = process.argv.slice(2);
if (!baselinePath || !currentPath) {
  console.error("usage: check-registry-lock.mjs <baseline.json> <current.json>");
  process.exit(2);
}
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const violations = lockViolations(read(baselinePath), read(currentPath));
if (violations.length > 0) {
  for (const v of violations) console.error(`::error::outbox registry lock: ${v}`);
  process.exit(1);
}
console.log("outbox registry lock: every pair on main is unchanged");
