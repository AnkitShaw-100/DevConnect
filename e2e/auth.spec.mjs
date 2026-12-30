// Sign-up and sign-in pages. The real Google and GitHub pages can't be driven
// from a test; tests/oauth.integration.mjs covers that round trip.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { test, expect } from "./fixtures.mjs";
import { runtimeDatabaseUrl } from "../src/lib/pooler-url.js";

const username = `e2e_join_${randomUUID().slice(0, 8)}`;

test.afterAll(async () => {
  for (let attempt = 1; ; attempt++) {
    const client = new pg.Client({ connectionString: runtimeDatabaseUrl(process.env.DATABASE_URL) });
    try {
      await client.connect();
      await client.query('DELETE FROM "User" WHERE username = $1', [username]);
      return;
    } catch (error) {
      if (attempt === 10) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    } finally {
      await client.end().catch(() => {});
    }
  }
});

test("sign-up fills the screen and offers Google, GitHub and email", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Where developers connect");
  for (const name of ["Continue with Google", "Continue with GitHub", "Create account"]) {
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", { name: "DevConnect home" })).toHaveAttribute("href", "/");
  // The app's own columns are out of the way, and come back elsewhere.
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
  await expect(page.getByRole("complementary")).toBeHidden();
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to DevConnect");
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
});

test("a provider that isn't set up says so", async ({ page }) => {
  await page.route("**/api/auth/providers", (route) => route.fulfill({ json: {} }));
  await page.goto("/register");
  await page.getByRole("button", { name: "Continue with GitHub" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "GitHub sign-in isn't available yet. Please use your email."
  );
  await expect(page).toHaveURL("/register");
});

test("a refused provider sign-in explains why", async ({ page }) => {
  await page.goto("/login?error=EmailInUse");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("already has a DevConnect account");
});

test("signing up with email: mistakes are shown, then the account works", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/register");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();

  await page.getByLabel("Name", { exact: true }).fill("Join Test");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email").fill(`${username}@e2e.test`);
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();

  await page.getByLabel("Password").fill("join-password-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/onboarding", { timeout: 45_000 });
});
