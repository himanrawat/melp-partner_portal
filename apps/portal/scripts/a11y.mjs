import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import AxeBuilder from "@axe-core/playwright";

const require = createRequire(import.meta.url);
// @axe-core/playwright supplies the same peer version locally before a fresh install.
const { chromium } = createRequire(require.resolve("@axe-core/playwright"))("playwright-core");
const locales = ["en", "ar", "de", "es", "fr", "hi", "pt", "vi"];
const port = Number(process.env.A11Y_PORT ?? 3100);
const base = process.env.A11Y_BASE_URL ?? `http://127.0.0.1:${port}`;
const externalServer = Boolean(process.env.A11Y_BASE_URL);
let server;
let browser;

async function waitUntilReady() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server?.exitCode !== null && server?.exitCode !== undefined)
      throw new Error(`Portal exited: ${server.exitCode}`);
    try {
      const response = await fetch(`${base}/en/sign-in`);
      if (response.ok) return;
    } catch {
      /* The server is starting. */
    }
    await delay(300);
  }
  throw new Error(`Portal did not become ready at ${base}`);
}

async function audit(locale, route, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  try {
    const response = await page.goto(`${base}/${locale}/${route}`, { waitUntil: "networkidle" });
    if (response?.status() !== 200) throw new Error(`${locale}/${route}: HTTP ${response?.status()}`);
    const language = await page.locator("html").getAttribute("lang");
    const direction = await page.locator("html").getAttribute("dir");
    if (language !== locale || direction !== (locale === "ar" ? "rtl" : "ltr")) {
      throw new Error(`${locale}/${route}: wrong lang or dir (${language}, ${direction})`);
    }
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) {
      throw new Error(`${locale}/${route}: horizontal page overflow at ${width}px`);
    }
    const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    if (report.violations.length) {
      const failures = report.violations.map(
        (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
      );
      throw new Error(`${locale}/${route} at ${width}px: ${failures.join("; ")}`);
    }
    if (route === "sign-in") {
      await page.locator('input[type="email"]').focus();
      await page.keyboard.press("Tab");
      const next = await page.evaluate(() => document.activeElement?.getAttribute("type"));
      if (next !== "password") throw new Error(`${locale}/sign-in: email does not tab to password`);
      await page.keyboard.press("Tab");
      const submit = await page.evaluate(() => document.activeElement?.getAttribute("type"));
      if (submit !== "submit") throw new Error(`${locale}/sign-in: password does not tab to submit`);
    }
    process.stdout.write(`PASS ${locale}/${route} ${width}px\n`);
  } finally {
    await context.close();
  }
}

try {
  if (!externalServer) {
    const next = require.resolve("next/dist/bin/next");
    server = spawn(process.execPath, [next, "start", "--port", String(port)], {
      cwd: new URL("..", import.meta.url),
      stdio: "ignore",
    });
  }
  await waitUntilReady();
  browser = await chromium.launch({ headless: true });
  for (const locale of locales) {
    for (const route of ["sign-in", "sign-up"]) {
      await audit(locale, route, 390);
      await audit(locale, route, 1280);
    }
  }
  process.stdout.write("Accessibility smoke check passed: 32 page/viewport combinations.\n");
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (server) {
    server.kill("SIGTERM");
    await new Promise((resolve) => server.once("exit", resolve));
  }
}
