import type { OutboxRegistry } from "./outbox.js";

/**
 * The registry lock (ADR 0006, amendment): `"topic@version" -> consumers`.
 * Once a pair is in the lock on `main`, its consumer list never changes and
 * the pair is never removed, because retained events of it still need exactly
 * those receipts. Adding a consumer means a new schema version.
 */
export type OutboxRegistryLock = Readonly<Record<string, readonly string[]>>;

/** The lock entries a registry implies. */
export function registryToLock(registry: OutboxRegistry): OutboxRegistryLock {
  const lock: Record<string, readonly string[]> = {};
  for (const [key, registration] of Object.entries(registry)) lock[key] = [...registration.consumers].sort();
  return lock;
}

/**
 * Every way `current` breaks `baseline`: a baseline pair missing from current,
 * or with a different consumer set. Pairs only in `current` are allowed.
 */
export function lockViolations(baseline: OutboxRegistryLock, current: OutboxRegistryLock): string[] {
  const violations: string[] = [];
  for (const [key, consumers] of Object.entries(baseline)) {
    const now = current[key];
    if (!now) {
      violations.push(`${key} was removed; retained events still need its consumers`);
      continue;
    }
    const before = [...consumers].sort().join(",");
    const after = [...now].sort().join(",");
    if (before !== after) {
      violations.push(`${key} consumers changed from [${before}] to [${after}]; publish a new schema version instead`);
    }
  }
  return violations;
}
