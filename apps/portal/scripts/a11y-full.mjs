import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import AxeBuilder from "@axe-core/playwright";

const require = createRequire(import.meta.url);
const { chromium } = createRequire(require.resolve("@axe-core/playwright"))("playwright-core");
const locales = ["en", "ar", "de", "es", "fr", "hi", "pt", "vi"];
const routes = [
  "home",
  "settings",
  "deals",
  "earnings",
  "enablement",
  "brand",
  "affiliates",
  "support",
  "team",
  "select-account",
];
const port = Number(process.env.A11Y_FULL_PORT ?? 3101);
const apiPort = Number(process.env.A11Y_MOCK_API_PORT ?? 3102);
const base = `http://127.0.0.1:${port}`;
const org = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Local Demo Partner",
  slug: "local-demo",
  role: "partner_admin",
};
const salesOrg = { ...org, role: "partner_sales" };
const user = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Accessibility Reviewer",
  email: "reviewer@example.test",
  approvalStatus: "approved",
  mustChangePassword: false,
  onboardingRequired: false,
};
/** GET /team (B-3): the admin, a colleague and a pending join request; "team-alone" is the admin only. */
const TEAM_REQUEST_ID = "33333333-3333-4333-8333-333333333333";
function teamFor(state) {
  const at = "2026-12-01T09:00:00.000Z";
  const admin = { id: "44444444-4444-4444-8444-444444444444", userId: user.id, name: user.name, email: user.email };
  const members = [{ ...admin, role: "partner_admin", joinedAt: at }];
  const joinRequests = [];
  if (state !== "team-alone") {
    members.push({
      id: "55555555-5555-4555-8555-555555555555",
      userId: "66666666-6666-4666-8666-666666666666",
      name: "Sam Sales",
      email: "sam@example.test",
      role: "partner_sales",
      joinedAt: at,
    });
    joinRequests.push({
      id: TEAM_REQUEST_ID,
      userId: "77777777-7777-4777-8777-777777777777",
      name: "Joe Join",
      email: "joe@example.test",
      requestedAt: at,
    });
  }
  return { members, joinRequests, allowMembers: true, refreshedAt: new Date().toISOString() };
}
/** How long "team-slow" and "deals-slow" hold their read, so the page's loading state can be seen. */
const SLOW_TEAM_MS = 2500;
/** GET /deals (B-4): one submitted referral; "deals-empty" has none. */
const DEAL_ID = "88888888-8888-4888-8888-888888888888";
const dealAt = "2026-12-01T09:00:00.000Z";
const dealSummary = {
  id: DEAL_ID,
  kind: "referral",
  direction: "outbound",
  favorite: false,
  company: "Example Customer",
  title: null,
  status: "submitted",
  protectionEndsAt: null,
  owner: user.name,
  updatedAt: dealAt,
};
function dealsFor(state) {
  const items = state === "deals-empty" ? [] : [dealSummary];
  return {
    items,
    counts: { outbound: items.length, inbound: 0, favorites: 0 },
    total: items.length,
    track: "referral",
    eligibility: { deal: { allowed: false, reason: "track" }, referral: { allowed: true } },
    refreshedAt: new Date().toISOString(),
  };
}
/** GET /deals/:id for the referral above, as the browser reads it when the record opens. */
const dealDetail = {
  ...dealSummary,
  customer: { company: "Example Customer", website: null, country: "india" },
  contact: { name: "Casey Contact", email: "casey@example.test", title: null },
  notes: null,
  submittedBy: user.name,
  submission: { state: "received", at: dealAt },
  review: { state: "waiting", dueBy: null, decidedAt: null, reason: null, note: null },
  actions: { extend: false, createWorkspace: false, addInfo: false },
  activity: [
    {
      id: "99999999-9999-4999-8999-999999999999",
      at: dealAt,
      actor: { kind: "partner", name: user.name },
      event: "submitted",
      note: null,
    },
  ],
  refreshedAt: dealAt,
};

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
      response.writeHead(down ? 503 : status, {
        "content-type": "application/json",
      });
      response.end(
        JSON.stringify(
          down
            ? { error: { code: "unavailable", message: "Down" } }
            : { items: [], refreshedAt: new Date().toISOString() },
        ),
      );
      return;
    }
    // GET /team (B-3): the team, an outage of this read alone ("team-down"), a slow read, or 403 for a basic role.
    if (request.url === "/team") {
      const reply = (code, body) => {
        response.writeHead(code, { "content-type": "application/json" });
        response.end(JSON.stringify(body));
      };
      if (state === "team-down") return reply(503, { error: { code: "unavailable", message: "Down" } });
      if (state === "sales")
        return reply(403, { error: { code: "forbidden", message: "Your role cannot view the team." } });
      if (state === "team-slow") return void setTimeout(() => reply(status, teamFor(state)), SLOW_TEAM_MS);
      return reply(status, teamFor(state));
    }
    // GET /deals (B-4): the list, empty, an outage ("deals-down"), 403 ("deals-denied") or a slow read.
    if (request.url?.startsWith("/deals?")) {
      const reply = (code, body) => {
        response.writeHead(code, { "content-type": "application/json" });
        response.end(JSON.stringify(body));
      };
      if (state === "deals-down") return reply(503, { error: { code: "unavailable", message: "Down" } });
      if (state === "deals-denied")
        return reply(403, { error: { code: "forbidden", message: "Your role cannot view deals." } });
      if (state === "deals-slow") return void setTimeout(() => reply(status, dealsFor(state)), SLOW_TEAM_MS);
      return reply(status, dealsFor(state));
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
  } catch {
    /* Wait for Next to start. */
  }
  await delay(300);
  return ready(attempt + 1);
}

function runSequentially(tasks) {
  return tasks.reduce((pending, task) => pending.then(task), Promise.resolve());
}

async function scan(locale, route, width, state = "active") {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  await context.addCookies([{ name: "a11y-state", value: state, url: base }]);
  const page = await context.newPage();
  try {
    const response = await page.goto(`${base}/${locale}/${route}`, {
      waitUntil: "networkidle",
    });
    if (response?.status() !== 200) throw new Error(`${locale}/${route} (${state}): HTTP ${response?.status()}`);
    const { lang, dir, overflow, headings, mains } = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      headings: document.querySelectorAll("h1").length,
      mains: document.querySelectorAll("main").length,
    }));
    if (lang !== locale || dir !== (locale === "ar" ? "rtl" : "ltr"))
      throw new Error(`${locale}/${route}: wrong language/direction (${lang}, ${dir})`);
    if (overflow || headings !== 1 || mains !== 1)
      throw new Error(`${locale}/${route} (${state}) ${width}px: overflow=${overflow}, h1=${headings}, main=${mains}`);
    if (route === "home" && ["active", "actions-down"].includes(state)) await page.waitForTimeout(1600);
    const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    if (report.violations.length) {
      const issues = report.violations
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)
        .join("; ");
      throw new Error(`${locale}/${route} (${state}) ${width}px: ${issues}`);
    }
    // Browser accessibility snapshots expose the names and order a screen reader receives.
    const snapshot = await page.locator("main").ariaSnapshot();
    if (!snapshot.includes("heading") || !snapshot.includes("level=1"))
      throw new Error(`${locale}/${route} (${state}): missing accessible page heading`);
    const focusable = await page
      .locator(
        "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])",
      )
      .count();
    if (focusable > 0) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(
        () => document.activeElement !== document.body && document.activeElement !== document.documentElement,
      );
      if (!focused) throw new Error(`${locale}/${route} (${state}): keyboard focus did not enter page`);
    }
    await checkDock(page, `${locale}/${route} (${state}) ${width}px`);
    scanned += 1;
    process.stdout.write(`PASS ${locale}/${route} ${state} ${width}px\n`);
  } finally {
    await context.close();
  }
}

/**
 * Corbel's dock is fixed, so it never widens the document and the overflow
 * check above can't see it run off the screen. It must fit the viewport with
 * 44px buttons, and the current page (when it has a dock button) in view.
 * One nav serves both placements: buttons for the other breakpoint are
 * display:none and are skipped.
 */
async function checkDock(page, where) {
  const dock = page.locator("nav:has(.cb-dock-btn)");
  if ((await dock.count()) === 0) return;
  const result = await page.evaluate(() => {
    const nav = document.querySelector("nav:has(.cb-dock-btn)").getBoundingClientRect();
    const shown = [...document.querySelectorAll(".cb-dock-btn")].filter((b) => b.offsetParent !== null);
    const fits = (el) => {
      const r = el.getBoundingClientRect();
      return r.left >= nav.left - 1 && r.right <= nav.right + 1 && r.top >= nav.top - 1 && r.bottom <= nav.bottom + 1;
    };
    return {
      onScreen: nav.left >= 0 && nav.right <= innerWidth && nav.top >= 0 && nav.bottom <= innerHeight,
      inside: shown.every(fits),
      small: shown.filter((b) => Math.round(b.getBoundingClientRect().width) < 44).length,
    };
  });
  if (!result.onScreen || !result.inside || result.small > 0)
    throw new Error(`${where}: dock ${JSON.stringify(result)}`);
}

/**
 * Home's Action Center against GET /actions (B-1), in English and Arabic:
 * an empty list says nothing needs the partner (not "not connected"), and an
 * outage of that read says actions are unavailable, with a keyboard-reachable
 * Try again that reads the page again.
 */
async function actionCenterCheck(locale, state, titles) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });
  // Past the one-time welcome screen, straight to Home with its Action Center.
  await context.addCookies([
    { name: "a11y-state", value: state, url: base },
    { name: "melp-welcomed", value: "1", url: base },
  ]);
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

async function actionCenterChecks() {
  const tasks = ["en", "ar"].flatMap((locale) => {
    const copy = JSON.parse(
      readFileSync(new URL(`../src/i18n/messages/${locale}.json`, import.meta.url), "utf8"),
    ).Actions;
    // Which empty wording shows depends on the Home stage; any of them proves the list was read, "not connected" does not.
    const empty = [copy.emptyTitle, copy.emptySetupTitle, copy.emptyWaitingTitle];
    return [
      () => actionCenterCheck(locale, "active", empty),
      () => actionCenterCheck(locale, "actions-down", [copy.errorTitle]),
    ];
  });
  await runSequentially(tasks);
}

/** The browser's call to the API for a team change, answered with CORS headers like the real API. */
function fulfilJson(route, body) {
  return route.fulfill({
    status: route.request().method() === "OPTIONS" ? 204 : 200,
    headers: {
      "access-control-allow-origin": base,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET, POST, PATCH, OPTIONS",
      "access-control-allow-headers": "content-type",
      "content-type": "application/json",
    },
    body: route.request().method() === "OPTIONS" ? "" : JSON.stringify(body),
  });
}

/**
 * Team (B-3) in English and Arabic: the loading state while GET /team is
 * slow, then a join request shown as pending and accepted with the keyboard;
 * the result is announced and focus moves to the members heading.
 */
async function teamCheck(locale) {
  const copy = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${locale}.json`, import.meta.url), "utf8"));
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await context.addCookies([{ name: "a11y-state", value: "team-slow", url: base }]);
  const page = await context.newPage();
  try {
    await page.goto(`${base}/${locale}/team`, { waitUntil: "commit" });
    const loading = page.locator('[aria-busy="true"] output').first();
    await loading.waitFor({ state: "attached" });
    if ((await loading.innerText()) !== copy.Workspace.loading)
      throw new Error(`${locale}/team: loading state says "${await loading.innerText()}"`);
    await page.locator("#team-members").waitFor();
    process.stdout.write(`PASS team ${locale} loading\n`);

    const pending = page.getByText(copy.Team.requestPending, { exact: true });
    if ((await pending.count()) !== 1) throw new Error(`${locale}/team: join request is not shown as pending`);
    const accepted = teamFor("team-alone");
    await page.route(`**/team/join-requests/${TEAM_REQUEST_ID}/accept`, (route) =>
      fulfilJson(route, {
        ...accepted,
        members: [
          ...accepted.members,
          {
            id: TEAM_REQUEST_ID,
            userId: "77777777-7777-4777-8777-777777777777",
            name: "Joe Join",
            email: "joe@example.test",
            role: "partner_sales",
            joinedAt: "2026-12-02T09:00:00.000Z",
          },
        ],
      }),
    );
    await page.locator(`#accept-${TEAM_REQUEST_ID}`).focus();
    await page.keyboard.press("Enter");
    const notice = copy.Team.requestAccepted.replace("{name}", "Joe Join");
    await page.locator('p[role="status"]', { hasText: notice }).waitFor();
    await page.waitForFunction(() => document.activeElement?.id === "team-members");
    // Contrast is measured on settled colours: wait for transitions (the saved row fading in) to end.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .every(
          (animation) => animation.playState !== "running" || animation.effect?.getTiming().iterations === Infinity,
        ),
    );
    const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    if (report.violations.length)
      throw new Error(
        `${locale}/team after accept: ${report.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" ")}`).join(", ")}`,
      );
    process.stdout.write(`PASS team ${locale} keyboard accept/announcement/focus\n`);
  } finally {
    await context.close();
  }
}

/**
 * Deals (B-4) in English and Arabic: the loading state while GET /deals is
 * slow, then a record opened with the keyboard; focus moves to its heading.
 */
async function dealsCheck(locale) {
  const copy = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${locale}.json`, import.meta.url), "utf8"));
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await context.addCookies([{ name: "a11y-state", value: "deals-slow", url: base }]);
  const page = await context.newPage();
  try {
    await page.goto(`${base}/${locale}/deals`, { waitUntil: "commit" });
    const loading = page.locator('[aria-busy="true"] output').first();
    await loading.waitFor({ state: "attached" });
    if ((await loading.innerText()) !== copy.Workspace.loading)
      throw new Error(`${locale}/deals: loading state says "${await loading.innerText()}"`);
    const open = page.getByRole("button", { name: dealSummary.company, exact: true });
    await open.waitFor();
    process.stdout.write(`PASS deals ${locale} loading\n`);

    await page.route(`**/deals/${DEAL_ID}`, (route) => fulfilJson(route, dealDetail));
    await open.focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement?.id === "deal-detail-title");
    // Contrast is measured on settled colours: wait for the detail's entrance transitions to end.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .every(
          (animation) => animation.playState !== "running" || animation.effect?.getTiming().iterations === Infinity,
        ),
    );
    const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    if (report.violations.length)
      throw new Error(
        `${locale}/deals detail: ${report.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" ")}`).join(", ")}`,
      );
    process.stdout.write(`PASS deals ${locale} keyboard open/focus\n`);
  } finally {
    await context.close();
  }
}

async function interactionChecks() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 900 },
    reducedMotion: "reduce",
  });
  await context.addCookies([{ name: "a11y-state", value: "active", url: base }]);
  const page = await context.newPage();
  try {
    await page.goto(`${base}/en/home`, { waitUntil: "networkidle" });
    // the avatar button: the top bar also has other expandable buttons (notifications)
    const menu = page.locator("header button.m-av[aria-expanded]").first();
    await menu.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(250);
    if ((await menu.getAttribute("aria-expanded")) !== "true") throw new Error("User menu does not open with Enter");
    if ((await page.getByRole("group").count()) !== 1) throw new Error("User menu has no accessible group");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    if ((await menu.getAttribute("aria-expanded")) !== "false") throw new Error("User menu does not close with Escape");
    if (!(await menu.evaluate((button) => button === document.activeElement)))
      throw new Error("Escape did not restore menu focus");
    process.stdout.write("PASS keyboard user menu Enter/Escape/focus return\n");

    await context.addCookies([{ name: "a11y-state", value: "picker", url: base }]);
    await page.goto(`${base}/ar/select-account`, { waitUntil: "networkidle" });
    const choice = page.locator("main li button").first();
    await choice.focus();
    await page.keyboard.press("Enter");
    await page.locator('main [role="alert"]').waitFor();
    process.stdout.write("PASS keyboard account choice/error announcement in Arabic\n");

    await page.route("**/api/auth/sign-in/email", (route) =>
      route.fulfill({
        status: route.request().method() === "OPTIONS" ? 204 : 401,
        headers: {
          "access-control-allow-origin": base,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "POST, OPTIONS",
          "access-control-allow-headers": "content-type",
          "content-type": "application/json",
        },
        body: route.request().method() === "OPTIONS" ? "" : "{}",
      }),
    );
    await page.goto(`${base}/en/sign-in`, { waitUntil: "networkidle" });
    await page.locator('input[type="email"]').fill("reviewer@example.test");
    await page.locator('input[type="password"]').fill("wrong-password");
    await page.locator('button[type="submit"]').focus();
    await page.keyboard.press("Enter");
    await page.locator("#sign-in-problem").waitFor();
    if ((await page.locator('input[type="email"]').getAttribute("aria-invalid")) !== "true")
      throw new Error("Sign-in failure does not mark the input invalid");
    const errorReport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    if (errorReport.violations.length)
      throw new Error(`Sign-in error accessibility: ${errorReport.violations.map((v) => v.id).join(", ")}`);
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
    const scanTasks = locales.flatMap((locale) =>
      [390, 1280].flatMap((width) => [
        ...routes.map((route) => () => scan(locale, route, width)),
        () => scan(locale, "home", width, "empty"),
        () => scan(locale, "home", width, "outage"),
        () => scan(locale, "home", width, "actions-down"),
        () => scan(locale, "earnings", width, "sales"),
        () => scan(locale, "home", width, "picker"),
        () => scan(locale, "team", width, "team-alone"),
        () => scan(locale, "team", width, "team-down"),
        () => scan(locale, "team", width, "sales"),
        () => scan(locale, "deals", width, "deals-empty"),
        () => scan(locale, "deals", width, "deals-down"),
        () => scan(locale, "deals", width, "deals-denied"),
      ]),
    );
    await runSequentially(scanTasks);
    process.stdout.write(`Full portal accessibility scan passed: ${scanned} page/state/viewport combinations.\n`);
  }
  await interactionChecks();
  await actionCenterChecks();
  await runSequentially(["en", "ar"].map((locale) => () => teamCheck(locale)));
  await runSequentially(["en", "ar"].map((locale) => () => dealsCheck(locale)));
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
