import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dbTests = fileURLToPath(new URL("../../../packages/db/src/testing", import.meta.url));

// Runs the shared acceptance tests (packages/db/test) against Drizzle's
// migrations, plus this spike's ORM-level tests.
export default defineConfig({
  test: {
    dir: fileURLToPath(new URL("../../..", import.meta.url)),
    include: ["packages/db/test/**/*.test.ts", "spikes/orm/drizzle/test/**/*.test.ts"],
    globalSetup: [`${dbTests}/global-setup.ts`],
    env: { DB_SCHEMA_APPLIER: fileURLToPath(new URL("./src/apply.ts", import.meta.url)) },
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
