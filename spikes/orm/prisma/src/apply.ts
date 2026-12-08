import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PRISMA = fileURLToPath(new URL("../node_modules/.bin/prisma", import.meta.url));

/** SchemaApplier for packages/db/test/harness.ts: applies Prisma 8 migrations as the owner. */
export default async function apply(ownerConnectionString: string): Promise<void> {
  await run(PRISMA, ["db", "migrate", "--no-advance-ref"], {
    cwd: ROOT,
    env: {
      ...process.env,
      DATABASE_URL: ownerConnectionString,
      PRISMA_DISABLE_TELEMETRY: "1",
      DO_NOT_TRACK: "1",
      CI: "true",
    },
  });
}
