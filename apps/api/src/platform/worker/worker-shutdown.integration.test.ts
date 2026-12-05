import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const fixture = fileURLToPath(new URL("./test-fixtures/shutdown-child.test-fixture.ts", import.meta.url));

describe("worker shutdown deadline (real process, real signal)", () => {
  it("exits 1 at the deadline while a handler is still running, without closing the pool under it", async () => {
    const child = spawn(process.execPath, ["--import", "@swc-node/register/esm-register", fixture, "800"], {
      cwd: fileURLToPath(new URL("../../..", import.meta.url)),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => (stdout += d.toString()));
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
    const exited = new Promise<number | null>((resolve) => child.on("exit", (code) => resolve(code)));
    while (!stdout.includes("ready")) await new Promise((r) => setTimeout(r, 25));

    const signalledAt = Date.now();
    child.kill("SIGTERM");
    const code = await exited;
    const elapsed = Date.now() - signalledAt;

    expect(code).toBe(1);
    expect(elapsed).toBeGreaterThanOrEqual(700);
    expect(elapsed).toBeLessThan(5_000);
    expect(stderr).toContain("worker shutdown deadline passed");
    expect(stdout).not.toContain("pool closed");
  });
});
