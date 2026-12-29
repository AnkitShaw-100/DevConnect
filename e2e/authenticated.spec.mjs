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

test("the search box finds people", async ({ page }) => {
  await login(page);
  const box = page.getByRole("complementary").getByRole("searchbox", { name: "Search people" });
  await box.fill("Priya");
  await box.press("Enter");
  await expect(page.getByRole("heading", { name: /Results for/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Priya Raman" }).first()).toBeVisible();
});

test("topics open from Explore and Trending, not from search", async ({ page }) => {
  await login(page);
  await page.goto("/explore");
  await page.getByRole("main").getByRole("link", { name: /#React ·/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "#React" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("article").first()).toContainText("#React");

  const rail = page.getByRole("complementary", { name: "Community highlights" });
  await rail.getByRole("link", { name: /Next\.js/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "#Next.js" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("article").first()).toContainText("#Next.js");

  await page.goto("/topic?name=nobody-posts-this");
  await expect(page.getByRole("main").getByText("No posts yet")).toBeVisible();
  await page.goto("/search?q=Kubernetes");
  await expect(page.getByRole("main").getByText("No people found")).toBeVisible();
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

  // Notifications live on their own page only, not repeated in the right rail.
  const rail = page.getByRole("complementary", { name: "Community highlights" });
  await expect(rail.getByText("Suggested for you")).toBeVisible();
  await expect(rail.getByText("Activity", { exact: true })).toHaveCount(0);
  // Everyone the server suggests, up to five (a fresh database has only three).
  const { users } = await (await page.request.get("/api/users/suggested")).json();
  expect(users.length).toBeGreaterThan(0);
  expect(users.length).toBeLessThanOrEqual(5);
  for (const { username } of users) {
    await expect(rail.locator(`a[href="/developers/${username}"]`)).toBeVisible();
  }
  await expect(rail.getByRole("status")).toHaveCount(0);
});

test("the left panel shows the unread notification count", async ({ page }) => {
  await login(page);
  // Never open /notifications as the demo user: that marks its seeded
  // notifications as seen for good. journeys.spec covers the page itself.
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: /Notifications, \d+ unread/ })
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
  for (const url of ["/", "/explore"]) {
    // The rail's real people replace the samples once loaded.
    const suggested = page.waitForResponse((res) => res.url().endsWith("/api/users/suggested"));
    await page.goto(url);
    await suggested;
    const rail = page.getByRole("complementary", { name: "Community highlights" });
    await expect(rail.getByRole("status")).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeAttached();
    for (const href of await page.locator('a[href^="/"]').evaluateAll((all) => all.map((a) => a.getAttribute("href")))) {
      links.add(href);
    }
  }
  const profiles = [...links].filter((href) => href.startsWith("/developers/"));
  expect(profiles.length).toBeGreaterThan(2); // a fresh database suggests three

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
