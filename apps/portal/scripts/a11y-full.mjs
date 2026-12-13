import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import AxeBuilder from "@axe-core/playwright";

const require = createRequire(import.meta.url);
const { chromium } = createRequire(require.resolve("@axe-core/playwright"))("playwright-core");
const locales = ["en", "ar", "de", "es", "fr", "hi", "pt", "vi"];
const routes = ["home", "settings", "deals", "earnings", "enablement", "brand", "affiliates", "support", "team", "select-account"];
const port = Number(process.env.A11Y_FULL_PORT ?? 3101);
const apiPort = Number(process.env.A11Y_MOCK_API_PORT ?? 3102);
const base = `http://127.0.0.1:${port}`;
const org = { id: "11111111-1111-4111-8111-111111111111", name: "Local Demo Partner", slug: "local-demo", role: "partner_admin" };
const salesOrg = { ...org, role: "partner_sales" };
const user = { id: "22222222-2222-4222-8222-222222222222", name: "Accessibility Reviewer", email: "reviewer@example.test", approvalStatus: "approved", mustChangePassword: false, onboardingRequired: false };
let browser;
let scanned = 0;
let portal;

function mockApi() {
  return createServer((request, response) => {
    const state = /(?:^|;\s*)a11y-state=([^;]+)/.exec(request.headers.cookie ?? "")?.[1] ?? "active";
    let status = 200;
    if (state === "outage") status = 503;
    if (state === "ended") status = 401;
    const chosen = state === "sales" ? salesOrg : org;
    const organizations = state === "empty" ? [] : [chosen];
    const activeOrganization = state === "picker" || state === "empty" ? null : chosen;
    let data = { error: "Not found" };
    // Must match MeResponseSchema, or the shell shows its outage screen on every page.
    if (request.url === "/me") data = { user, activeOrganization, joinRequest: null };
    if (request.url === "/me/organizations") data = { organizations };
    // GET /actions (B-1): an empty list, or an outage of this read alone ("actions-down").
    if (request.url === "/actions") {
      const down = state === "actions-down";
      response.writeHead(down ? 503 : status, { "content-type": "application/json" });
      response.end(JSON.stringify(down ? { error: { code: "unavailable", message: "Down" } } : { items: [], refreshedAt: new Date().toISOString() }));
      return;
    }
    response.writeHead(request.url === "/me" || request.url === "/me/organizations" ? status : 404, {
      "content-type": "application/json",
    });
    response.end(JSON.stringify(data));
  });
}

async function ready(attempt = 0) {
  if (attempt >= 100) throw new Error("Portal did not start");
  if (portal?.exitCode !== null && portal?.exitCode !== undefined) throw new Error(`Portal exited: ${portal.exitCode}`);
  try {
    if ((await fetch(`${base}/en/sign-in`)).ok) return;
  } catch { /* Wait for Next to start. */ }
  await delay(300);
  return ready(attempt + 1);
}

function runSequentially(tasks) {
  return tasks.reduce((pending, task) => pending.then(task), Promise.resolve());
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
    if (route === "home" && ["active", "actions-down"].includes(state)) await page.waitForTimeout(1600);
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
    await checkDock(page, `${locale}/${route} (${state}) ${width}px`, width);
    scanned += 1;
    process.stdout.write(`PASS ${locale}/${route} ${state} ${width}px\n`);
  } finally {
    await context.close();
  }
}

/**
 * The dock is fixed, so it never widens the document and the overflow check
 * above can't see it run off the screen. It must fit the viewport with
 * 44px buttons and the current page in view; below lg, a role with more
 * pages than fit scrolls the bar, and a focused button scrolls into view.
 */
async function checkDock(page, where, width) {
  if ((await page.locator(".m-dock nav").count()) === 0) return;
  const inView = () => page.evaluate(() => {
    const nav = document.querySelector(".m-dock nav").getBoundingClientRect();
    const fits = (el) => {
      const r = el?.getBoundingClientRect();
      return r ? r.left >= nav.left - 1 && r.right <= nav.right + 1 && r.top >= nav.top - 1 && r.bottom <= nav.bottom + 1 : true;
    };
    const sizes = [...document.querySelectorAll(".m-dock-btn")].map((b) => Math.round(b.getBoundingClientRect().width));
    return {
      onScreen: nav.left >= 0 && nav.right <= innerWidth && nav.top >= 0 && nav.bottom <= innerHeight,
      current: fits(document.querySelector('.m-dock [aria-current="page"]')),
      focused: fits(document.activeElement?.closest(".m-dock") ? document.activeElement : null),
      small: sizes.filter((w) => w < 44).length,
    };
  });
  const first = await inView();
  if (!first.onScreen || !first.current || first.small > 0) throw new Error(`${where}: dock ${JSON.stringify(first)}`);
  if (width >= 1024) return;
  await page.locator(".m-dock-btn").last().focus();
  await page.waitForTimeout(150);
  const last = await inView();
  if (!last.focused) {
    const debug = await page.evaluate(() => {
      const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; };
      const t = document.querySelector(".m-dock-track");
      return { nav: r(document.querySelector(".m-dock nav")), focused: r(document.activeElement), active: document.activeElement.className, scroll: t.scrollLeft, sw: t.scrollWidth, cw: t.clientWidth };
    });
    throw new Error(`${where}: focused dock button scrolled out of view ${JSON.stringify(debug)}`);
  }
}

/**
 * Home's Action Center against GET /actions (B-1), in English and Arabic:
 * an empty list says nothing needs the partner (not "not connected"), and an
 * outage of that read says actions are unavailable, with a keyboard-reachable
 * Try again that reads the page again.
 */
async function actionCenterChecks() {
  for (const locale of ["en", "ar"]) {
    const copy = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${locale}.json`, import.meta.url), "utf8")).Actions;
    // Which empty wording shows depends on the Home stage; any of them proves the list was read, "not connected" does not.
    const empty = [copy.emptyTitle, copy.emptySetupTitle, copy.emptyWaitingTitle];
    for (const [state, titles] of [["active", empty], ["actions-down", [copy.errorTitle]]]) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
      // Past the one-time welcome screen, straight to Home with its Action Center.
      await context.addCookies([{ name: "a11y-state", value: state, url: base }, { name: "melp-welcomed", value: "1", url: base }]);
      const page = await context.newPage();
      try {
        await page.goto(`${base}/${locale}/home`, { waitUntil: "networkidle" });
        const card = page.locator("#home-actions-card");
        const heading = card.getByRole("heading", { level: 3 });
        const shows = async () => {
          await heading.first().waitFor();
          const text = await heading.first().innerText();
          if (!titles.includes(text)) throw new Error(`${locale}/home (${state}): Action Center says "${text}"`);
        };
        await shows();
        if (state === "actions-down") {
          await card.getByRole("button").focus();
          const reread = page.waitForResponse((response) => response.url().includes(`/${locale}/home`));
          await page.keyboard.press("Enter");
          await reread;
          await shows();
        }
        process.stdout.write(`PASS action center ${locale} ${state}\n`);
      } finally {
        await context.close();
      }
    }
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
    const scanTasks = locales.flatMap((locale) => [390, 1280].flatMap((width) => [
      ...routes.map((route) => () => scan(locale, route, width)),
      () => scan(locale, "home", width, "empty"),
      () => scan(locale, "home", width, "outage"),
      () => scan(locale, "home", width, "actions-down"),
      () => scan(locale, "earnings", width, "sales"),
      () => scan(locale, "home", width, "picker"),
    ]));
    await runSequentially(scanTasks);
    process.stdout.write(`Full portal accessibility scan passed: ${scanned} page/state/viewport combinations.\n`);
  }
  await interactionChecks();
  await actionCenterChecks();
  await runSequentially(["en", "ar"].map((locale) => () => scan(locale, "home", 320)));
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  portal?.kill("SIGTERM");
  if (portal) await new Promise((resolve) => portal.once("exit", resolve));
  await new Promise((resolve) => api.close(resolve));
}
