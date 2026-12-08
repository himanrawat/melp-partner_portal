import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dbTests = fileURLToPath(new URL("../../../packages/db/src/testing", import.meta.url));

// Runs the shared acceptance tests (packages/db/test) against Prisma 8's
// migrations, plus this spike's ORM-level tests.
export default defineConfig({
  test: {
    dir: fileURLToPath(new URL("../../..", import.meta.url)),
    // Frozen evidence for ADR 0005: the shared tests the ORMs were judged on.
    // Later packages/db tests (e.g. outbox.test.ts) cover schema the spikes never had.
    include: [
      "packages/db/test/{tenancy,commercial-rules,ledger,schema-objects}.test.ts",
      "spikes/orm/prisma/test/**/*.test.ts",
    ],
    globalSetup: [`${dbTests}/global-setup.ts`],
    env: { DB_SCHEMA_APPLIER: fileURLToPath(new URL("./src/apply.ts", import.meta.url)) },
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
