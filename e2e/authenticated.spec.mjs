// Signed-in e2e (Milestone 11). The other specs run logged OUT (dummy data);
// these log in as a seeded user and assert the real DB-backed paths render.
// READ-ONLY on purpose — no posting/liking/following — so they don't mutate the
// shared database the integration tests count on.
import { test, expect } from "./fixtures.mjs";

async function login(page) {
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
  await login(page);
  await expect(page.getByRole("heading", { name: /Welcome back, Jordan/ })).toBeVisible();
  await expect(page.getByPlaceholder("What are you building?")).toBeVisible();
  // The Post.type selector (Milestone 9) is present on the DB composer.
  await expect(page.getByRole("combobox", { name: "Post type" })).toBeVisible();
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

test("the app shell reflects the signed-in user (navbar + sidebar islands)", async ({ page }) => {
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

  // Sidebar profile island: real follower/post counts, not the demo 1,204 / 86.
  await expect(page.locator('[data-shell-stat="followers"]')).not.toHaveText("1,204");
  await expect(page.locator('[data-shell-stat="posts"]')).not.toHaveText("86");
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
