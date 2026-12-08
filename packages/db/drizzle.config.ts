import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  // Roles are created by infrastructure; migrations never create or drop them.
  entities: { roles: false },
});
