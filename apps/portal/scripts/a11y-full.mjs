import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import AxeBuilder from "@axe-core/playwright";

const require = createRequire(import.meta.url);
const { chromium } = createRequire(require.resolve("@axe-core/playwright"))("playwright-core");
const locales = ["en", "ar", "de", "es", "fr", "hi", "pt", "vi"];
const routes = ["home", "settings", "deals", "earnings", "enablement", "brand", "affiliates", "team", "select-account"];
const port = Number(process.env.A11Y_FULL_PORT ?? 3101);
const apiPort = Number(process.env.A11Y_MOCK_API_PORT ?? 3102);
const base = `http://127.0.0.1:${port}`;
const org = { id: "11111111-1111-4111-8111-111111111111", name: "Local Demo Partner", role: "partner_admin" };
const salesOrg = { ...org, role: "partner_sales" };
const user = { id: "22222222-2222-4222-8222-222222222222", name: "Accessibility Reviewer", email: "reviewer@example.test", approvalStatus: "approved" };
let browser;
let scanned = 0;
let portal;

function mockApi() {
  return createServer((request, response) => {
    const state = /(?:^|;\s*)a11y-state=([^;]+)/.exec(request.headers.cookie ?? "")?.[1] ?? "active";
    const status = state === "outage" ? 503 : state === "ended" ? 401 : 200;
    const chosen = state === "sales" ? salesOrg : org;
    const organizations = state === "empty" ? [] : [chosen];
    const activeOrganization = state === "picker" || state === "empty" ? null : chosen;
    const data = request.url === "/me"
      ? { user, activeOrganization }
      : request.url === "/me/organizations"
        ? { organizations }
        : { error: "Not found" };
    response.writeHead(request.url === "/me" || request.url === "/me/organizations" ? status : 404, {
      "content-type": "application/json",
    });
    response.end(JSON.stringify(data));
  });
}

async function ready() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (portal?.exitCode !== null && portal?.exitCode !== undefined) throw new Error(`Portal exited: ${portal.exitCode}`);
    try {
      if ((await fetch(`${base}/en/sign-in`)).ok) return;
    } catch { /* Wait for Next to start. */ }
    await delay(300);
  }
  throw new Error("Portal did not start");
}

async function scan(locale, route, width, state = "active") {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  await context.addCookies([{ name: "a11y-state", value: state, url: base }]);
  const page = await context.newPage();
  try {
    const response = await page.goto(`${base}/${locale}/${route}`, { waitUntil: "networkidle" });
    if (response?.status() !== 200) throw new Error(`${locale}/${route} (${state}): HTTP ${response?.status()}`);
    const { lang, dir, overflow, headings, mains } = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      headings: document.querySelectorAll("h1").length,
      mains: document.querySelectorAll("main").length,
    }));
    if (lang !== locale || dir !== (locale === "ar" ? "rtl" : "ltr")) throw new Error(`${locale}/${route}: wrong language/direction (${lang}, ${dir})`);
    if (overflow || headings !== 1 || mains !== 1) throw new Error(`${locale}/${route} (${state}) ${width}px: overflow=${overflow}, h1=${headings}, main=${mains}`);
    if (route === "home" && state === "active") await page.waitForTimeout(1600);
    const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    if (report.violations.length) {
      const issues = report.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`).join("; ");
      throw new Error(`${locale}/${route} (${state}) ${width}px: ${issues}`);
    }
    // Browser accessibility snapshots expose the names and order a screen reader receives.
    const snapshot = await page.locator("main").ariaSnapshot();
    if (!snapshot.includes("heading") || !snapshot.includes("level=1")) throw new Error(`${locale}/${route} (${state}): missing accessible page heading`);
    const focusable = await page.locator('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])').count();
    if (focusable > 0) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => document.activeElement !== document.body && document.activeElement !== document.documentElement);
      if (!focused) throw new Error(`${locale}/${route} (${state}): keyboard focus did not enter page`);
    }
    scanned += 1;
    process.stdout.write(`PASS ${locale}/${route} ${state} ${width}px\n`);
  } finally {
    await context.close();
  }
}

async function interactionChecks() {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 }, reducedMotion: "reduce" });
  await context.addCookies([{ name: "a11y-state", value: "active", url: base }]);
  const page = await context.newPage();
  try {
    await page.goto(`${base}/en/home`, { waitUntil: "networkidle" });
    // the avatar button: the top bar also has other expandable buttons (notifications)
    const menu = page.locator("header button.m-av[aria-expanded]").first();
    await menu.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(250);
    if (await menu.getAttribute("aria-expanded") !== "true") throw new Error("User menu does not open with Enter");
    if (await page.getByRole("group").count() !== 1) throw new Error("User menu has no accessible group");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    if (await menu.getAttribute("aria-expanded") !== "false") throw new Error("User menu does not close with Escape");
    if (!(await menu.evaluate((button) => button === document.activeElement))) throw new Error("Escape did not restore menu focus");
    process.stdout.write("PASS keyboard user menu Enter/Escape/focus return\n");

    await context.addCookies([{ name: "a11y-state", value: "picker", url: base }]);
    await page.goto(`${base}/ar/select-account`, { waitUntil: "networkidle" });
    const choice = page.locator("main li button").first();
    await choice.focus();
    await page.keyboard.press("Enter");
    await page.locator('main [role="alert"]').waitFor();
    process.stdout.write("PASS keyboard account choice/error announcement in Arabic\n");

    await page.route("**/api/auth/sign-in/email", (route) => route.fulfill({
      status: route.request().method() === "OPTIONS" ? 204 : 401,
      headers: {
        "access-control-allow-origin": base,
        "access-control-allow-credentials": "true",
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "content-type": "application/json",
      },
      body: route.request().method() === "OPTIONS" ? "" : "{}",
    }));
    await page.goto(`${base}/en/sign-in`, { waitUntil: "networkidle" });
    await page.locator('input[type="email"]').fill("reviewer@example.test");
    await page.locator('input[type="password"]').fill("wrong-password");
    await page.locator('button[type="submit"]').focus();
    await page.keyboard.press("Enter");
    await page.locator("#sign-in-problem").waitFor();
    if (await page.locator('input[type="email"]').getAttribute("aria-invalid") !== "true") throw new Error("Sign-in failure does not mark the input invalid");
    const errorReport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    if (errorReport.violations.length) throw new Error(`Sign-in error accessibility: ${errorReport.violations.map((v) => v.id).join(", ")}`);
    process.stdout.write("PASS keyboard sign-in error identification/announcement\n");
  } finally {
    await context.close();
  }
}

const api = mockApi();
try {
  await new Promise((resolve) => api.listen(apiPort, "127.0.0.1", resolve));
  const next = require.resolve("next/dist/bin/next");
  portal = spawn(process.execPath, [next, "start", "--port", String(port)], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, API_INTERNAL_URL: `http://127.0.0.1:${apiPort}` },
    stdio: "ignore",
  });
  await ready();
  browser = await chromium.launch({ headless: true });
  if (process.env.A11Y_FULL_INTERACTIONS_ONLY !== "1") {
    for (const locale of locales) {
      for (const width of [390, 1280]) {
        for (const route of routes) await scan(locale, route, width);
        await scan(locale, "home", width, "empty");
        await scan(locale, "home", width, "outage");
        await scan(locale, "earnings", width, "sales");
        await scan(locale, "home", width, "picker");
      }
    }
    process.stdout.write(`Full portal accessibility scan passed: ${scanned} page/state/viewport combinations.\n`);
  }
  await interactionChecks();
  for (const locale of ["en", "ar"]) await scan(locale, "home", 320);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  portal?.kill("SIGTERM");
  if (portal) await new Promise((resolve) => portal.once("exit", resolve));
  await new Promise((resolve) => api.close(resolve));
}
