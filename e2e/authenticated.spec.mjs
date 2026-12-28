// Signed-in e2e (Milestone 11). The other specs run logged OUT (dummy data);
// these log in as a seeded user and assert the real DB-backed paths render.
// READ-ONLY on purpose — no posting/liking/following — so they don't mutate the
// shared database the integration tests count on.
import { existsSync, readFileSync } from "node:fs";
import { test, expect } from "./fixtures.mjs";
import { DEMO_SESSION } from "./session.mjs";

// Open the home page as the demo user, with the session global-setup saved.
async function login(page) {
  if (!existsSync(DEMO_SESSION)) return loginWithForm(page);
  const { cookies } = JSON.parse(readFileSync(DEMO_SESSION, "utf8"));
  await page.context().addCookies(cookies);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Welcome back, Jordan/ })).toBeVisible({
    timeout: 30_000,
  });
}

async function loginWithForm(page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("jordanlee@devconnect.test");
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign in" }).click();
  // Sign-in redirects to the DB-backed personalized home, whose first render
  // runs the feed query against the (remote) database — legitimately slower than
  // a static page, and all three signed-in specs log in at once. Allow for that
  // round-trip rather than Playwright's 5s default; the heading must still appear.
  // 30s: the slowest single page in the suite, and this dev machine's disk is
  // slow enough under parallel load that 20s occasionally wasn't enough.
  await expect(page.getByRole("heading", { name: /Welcome back, Jordan/ })).toBeVisible({
    timeout: 30_000,
  });
}

test("signed-in home renders the personalized DB feed with a composer", async ({ page }) => {
  await loginWithForm(page);
  await expect(page.getByRole("heading", { name: /Welcome back, Jordan/ })).toBeVisible();
  await expect(page.getByPlaceholder("What are you building?")).toBeVisible();
});

test("search finds a seeded developer by name", async ({ page }) => {
  await login(page);
  await page.goto("/search?q=Priya");
  await expect(page.getByRole("heading", { name: /Results for/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Priya Raman" }).first()).toBeVisible();
});

test("signed-in explore lists developers to follow", async ({ page }) => {
  await login(page);
  await page.getByRole("link", { name: "Explore" }).first().click();
  await expect(page.getByRole("heading", { name: "Explore", exact: true })).toBeVisible();
  // At least one follow control is present (seeded users jordanlee can follow).
  await expect(page.getByRole("button", { name: /^Follow / }).first()).toBeVisible();
});

test("the app shell reflects the signed-in user (navbar island)", async ({ page }) => {
  await login(page);

  // Navbar auth island: the "Sign in" link is replaced by the account menu with
  // a WORKING Sign out (disabled in the logged-out demo).
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).not.toHaveAttribute(
    "aria-disabled",
    "true"
  );
  await page.keyboard.press("Escape");

  // Right-rail Activity island: the viewer's real notifications.
  const rail = page.getByRole("complementary", { name: "Community highlights" });
  await expect(rail.getByText("Activity", { exact: true })).toBeVisible();
  await expect(
    rail.getByText(/started following you|liked your post|commented on your post/).first()
  ).toBeVisible();
});

test("the notifications page lists seeded activity and the bell shows a count", async ({ page }) => {
  await login(page);
  // The navbar bell island fetches the real unread count (jordanlee has seeded
  // notifications) and shows it in its label. Read-only: we never mark them read.
  await expect(page.getByRole("link", { name: /Notifications, \d+ unread/ })).toBeVisible();

  await page.goto("/notifications");
  await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeVisible();
  await expect(
    page.getByText(/started following you|liked your post|commented on your post/).first()
  ).toBeVisible();
});

test("the new-message picker lists followed people and still searches everyone", async ({ page }) => {
  await login(page);
  await page.goto("/messages");
  await page.getByRole("button", { name: "New message" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("list", { name: "People you follow" }).getByRole("listitem").first()).toBeVisible();

  // By name, and by @username exactly as the app shows it.
  for (const query of ["Priya", "@priyacodes"]) {
    await dialog.getByRole("textbox", { name: "Search people" }).fill(query);
    await expect(dialog.getByRole("list", { name: "Search results" }).getByText("Priya Raman")).toBeVisible();
  }
  await dialog.getByRole("textbox", { name: "Search people" }).fill("@nobody_has_this_name");
  await expect(dialog.getByText("No people found.")).toBeVisible();

  // A failing search says so instead of claiming nobody matches.
  await page.route("**/api/users/search*", (route) =>
    route.fulfill({ status: 200, contentType: "text/plain", body: "not json" })
  );
  await dialog.getByRole("textbox", { name: "Search people" }).fill("Daniel");
  await expect(dialog.getByText("Search isn't working right now.")).toBeVisible();
});

test("every person and section linked from the signed-in pages opens", async ({ page }) => {
  await login(page);
  const links = new Set();
  for (const url of ["/explore", "/notifications"]) {
    await page.goto(url);
    // The rail's real people replace the samples once loaded.
    const rail = page.getByRole("complementary", { name: "Community highlights" });
    await expect(rail.getByText("Activity", { exact: true })).toBeVisible();
    await expect(rail.getByRole("status")).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeAttached();
    for (const href of await page.locator('a[href^="/"]').evaluateAll((all) => all.map((a) => a.getAttribute("href")))) {
      links.add(href);
    }
  }
  const profiles = [...links].filter((href) => href.startsWith("/developers/"));
  expect(profiles.length).toBeGreaterThan(3);

  // Plain requests with the session cookie: fast, and they see the same HTML.
  const broken = [];
  const queue = [...links];
  const check = async () => {
    for (let href = queue.pop(); href; href = queue.pop()) {
      const response = await page.request.get(href);
      const html = await response.text();
      if (response.status() >= 400 || /<h1[^>]*>(Page not found|Something went wrong)/.test(html)) broken.push(href);
    }
  };
  await Promise.all([check(), check()]);
  expect(broken).toEqual([]);
});

test("a signed-in visitor sees another developer's real profile", async ({ page }) => {
  await login(page);
  await page.goto("/developers/priyacodes");
  await expect(page.getByRole("heading", { level: 1, name: "Priya Raman" })).toBeVisible();
  // The sample profile claims thousands of followers; the seeded account has few.
  const followers = page.getByRole("main").locator('[data-stat="Followers"] dd');
  expect(Number((await followers.textContent()).replaceAll(",", ""))).toBeLessThan(100);
});
