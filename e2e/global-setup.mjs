import { chromium } from "@playwright/test";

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

export default async function globalSetup(config) {
  const baseURL = config.projects[0].use.baseURL;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const route of routes) {
    await page.goto(`${baseURL}${route}`, { timeout: 120_000 });
    await page.waitForSelector("html[data-hydrated]", { state: "attached", timeout: 120_000 });
  }
  await page.close();
  await warmSignedIn(browser, baseURL);
  await browser.close();
}
