import { fileURLToPath } from "node:url";
import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// Integration tests against a real, migrated PostgreSQL (@melp/db/testing).
// Needs DATABASE_ADMIN_URL, or the local compose database by default.
export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: {
    include: ["src/**/*.integration.test.ts"],
    globalSetup: [fileURLToPath(import.meta.resolve("@melp/db/testing/global-setup"))],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
