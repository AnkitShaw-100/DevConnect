import { runtimeDatabaseUrl } from "../src/lib/pooler-url.js";
import "dotenv/config";
import { chromium } from "@playwright/test";
import pg from "pg";
import { rmSync } from "node:fs";
import { DEMO_SESSION } from "./session.mjs";

// Runs once after the web server starts and before any test. Loading each
// route once warms the server and the disk cache, so the first tests aren't
// slowed down by a cold start (on a busy machine, cold first loads took
// 15-40s and used up the 30s test timeout). Tests still run every page
// themselves; this only removes start-up cost.
// Includes an unknown username: those render on request (not prerendered),
// a slower code path that every not-found test hits on its first visit.
const routes = [
  "/",
  "/explore",
  "/bookmarks",
  "/profile",
  "/developers/priyacodes",
  "/developers/warm-up-unknown-user",
  "/not-a-page",
];

// The signed-in, DB-backed routes (Milestone 11) are dynamic and hit the remote
// database, so their first render is the slowest of all. Warm them with one
// throwaway login — a middleware rewrite serves the DB pages at /, /explore and
// /bookmarks once a session cookie is present. Best-effort: a login hiccup must
// not abort the whole suite, so failures here are swallowed.
async function warmSignedIn(browser, baseURL) {
  const page = await browser.newPage();
  try {
    await page.goto(`${baseURL}/login`, { timeout: 120_000 });
    await page.getByLabel("Email").fill("jordanlee@devconnect.test");
    await page.getByLabel("Password").fill("password123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page
      .getByRole("heading", { name: /Welcome back, Jordan/ })
      .waitFor({ timeout: 120_000 });
    // Reused by authenticated.spec: sign-ins are rate limited per IP (10 per 15
    // minutes), so the specs can't each go through the login form.
    await page.context().storageState({ path: DEMO_SESSION });
    for (const route of ["/explore", "/bookmarks", "/search?q=Priya"]) {
      await page.goto(`${baseURL}${route}`, { timeout: 120_000 });
      await page.waitForSelector("html[data-hydrated]", { state: "attached", timeout: 120_000 });
    }
  } catch (err) {
    console.warn("[global-setup] signed-in warm-up skipped:", err?.message ?? err);
  } finally {
    await page.close();
  }
}

// Milestone 14: rate-limit counters live in Postgres and are keyed by IP for
// auth. On localhost every request shares one IP, so without this reset the
// "auth:ip:..." counter would accumulate across repeated e2e runs and
// eventually block the warm-up / authenticated logins. Clearing it gives each
// run a clean budget; it does not weaken the control (production keys by the
// real per-caller IP). Uses a raw pg client (not the Prisma client, whose .ts
// generated files don't load in Playwright's plain-node setup context).
// Best-effort: a DB hiccup must not abort the suite.
async function resetRateLimits() {
  const connectionString = process.env.DATABASE_URL && runtimeDatabaseUrl(process.env.DATABASE_URL);
  if (!connectionString) return;
  const client = new pg.Client({ connectionString });
  try {
    await client.connect();
    await client.query('DELETE FROM "RateLimit"');
  } catch (err) {
    console.warn("[global-setup] rate-limit reset skipped:", err?.message ?? err);
  } finally {
    await client.end().catch(() => {});
  }
}

export default async function globalSetup(config) {
  const baseURL = config.projects[0].use.baseURL;
  await resetRateLimits();
  rmSync(DEMO_SESSION, { force: true }); // never reuse a previous run's session
  const browser = await chromium.launch();
  for (const route of routes) {
    // A tab each: the personal routes redirect to /login in the browser, which
    // could otherwise land mid-way through opening the next route.
    const page = await browser.newPage();
    await page.goto(`${baseURL}${route}`, { timeout: 120_000 });
    await page.waitForSelector("html[data-hydrated]", { state: "attached", timeout: 120_000 });
    await page.close();
  }
  await warmSignedIn(browser, baseURL);
  await browser.close();
}
