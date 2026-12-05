import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["src/testing/global-setup.ts"],
    // Each test file creates and drops its own database.
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
