import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// SWC emits the decorator metadata NestJS dependency injection needs;
// Vitest's default transformer (esbuild) does not.
// Unit tests only: *.integration.test.ts need PostgreSQL (vitest.integration.config.ts).
export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: { include: ["src/**/*.test.ts"], exclude: ["src/**/*.integration.test.ts"] },
});
