import { test, expect, markDocument, expectSameDocument } from "./fixtures.mjs";

// Milestone 18: logged out. Home and Explore are public; the personal routes
// (Bookmarks, My Profile) redirect to the sign-in page.
const publicPages = [
  { path: "/", link: "Home", heading: "See what developers are building" },
  { path: "/explore", link: "Explore", heading: "Explore" },
];

function primaryNav(page) {
  return page.getByRole("navigation", { name: "Primary" });
}

for (const { path, link, heading } of publicPages) {
  test(`direct load of ${path} shows its page and active link`, async ({ page }) => {
    await page.goto(path);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(primaryNav(page).getByRole("link", { name: link })).toHaveAttribute(
      "aria-current",
      "page"
    );
    // Exactly one sidebar link is active at a time.
    await expect(primaryNav(page).locator('[aria-current="page"]')).toHaveCount(1);
  });
}

test("personal routes redirect a logged-out visitor to sign in", async ({ page }) => {
  for (const path of ["/bookmarks", "/profile"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
  }
});

test("sidebar links navigate client-side without a page reload", async ({ page }) => {
  await page.goto("/");
  await markDocument(page);

  await primaryNav(page).getByRole("link", { name: "Explore" }).click();
  await expect(page).toHaveURL("/explore");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Explore");
  await expect(primaryNav(page).getByRole("link", { name: "Explore" })).toHaveAttribute(
    "aria-current",
    "page"
  );

  await primaryNav(page).getByRole("link", { name: "Home" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("See what developers are building");

  await expectSameDocument(page);
});

test("browser back and forward buttons move between routes", async ({ page }) => {
  await page.goto("/");
  await primaryNav(page).getByRole("link", { name: "Explore" }).click();
  await expect(page).toHaveURL("/explore");

  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("See what developers are building");

  await page.goForward();
  await expect(page).toHaveURL("/explore");
  await expect(primaryNav(page).getByRole("link", { name: "Explore" })).toHaveAttribute(
    "aria-current",
    "page"
  );
});

test("the logo links home and the navbar offers sign in / sign up", async ({ page }) => {
  await page.goto("/explore");

  // No fake account menu for logged-out visitors. (A "Sign in" link also lives
  // in the sidebar sign-up card, so scope these to the navbar.)
  const navbar = page.getByRole("banner");
  await expect(navbar.getByRole("button", { name: "Account menu" })).toHaveCount(0);
  await expect(navbar.getByRole("link", { name: "Sign in" })).toBeVisible();

  await navbar.getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL("/register");

  await page.goto("/explore");
  await page.getByRole("link", { name: "DevConnect home" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("See what developers are building");
});

test("the home feed shows the public hero and three posts", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("See what developers are building");
  await expect(page.getByRole("region", { name: "Feed" }).getByRole("article")).toHaveCount(3);
});

test("navigating after scrolling shows the new page from the top", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/");
  // Scroll to the bottom; any offset past ~120px puts the next page's heading
  // (which starts ~80px down) out of view, which is what this test needs.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);

  await primaryNav(page).getByRole("link", { name: "Explore" }).click();
  await expect(page).toHaveURL("/explore");

  // The heading must be in view and not hidden behind the sticky navbar.
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Explore");
  await expect(heading).toBeInViewport();
  // Polled, because Next.js applies the scroll just after the new page renders.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const header = document.querySelector("header").getBoundingClientRect();
        const h1 = document.querySelector("h1").getBoundingClientRect();
        return h1.top - header.bottom;
      })
    )
    .toBeGreaterThanOrEqual(0);
});

test("the layout shell is preserved across navigations", async ({ page }) => {
  await page.goto("/");
  const suggestions = page.getByRole("complementary", { name: "Community highlights" });
  await expect(suggestions.getByRole("button", { name: "Follow Sofia Martins" })).toBeVisible();

  // The sidebar lives in the root layout, which isn't re-rendered on navigation.
  await primaryNav(page).getByRole("link", { name: "Explore" }).click();
  await expect(page).toHaveURL("/explore");
  await expect(suggestions.getByRole("button", { name: "Follow Sofia Martins" })).toBeVisible();
});

test("the bottom tab bar is only for phones", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Bottom" })).toBeHidden();
});
