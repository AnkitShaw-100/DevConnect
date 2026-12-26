import { test, expect } from "./fixtures.mjs";

// Milestone 18: logged out. Following prompts sign-up from every surface; the
// post "…" menu still reads (profile link, bookmark/report) but its write
// actions open the sign-up prompt.
async function expectSignupPrompt(page, action) {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Join DevConnect" })).toBeVisible();
  await expect(dialog).toContainText(`Sign up to ${action}.`);
}

test("following a developer opens the sign-up prompt from any surface", async ({ page }) => {
  await page.goto("/");
  const sidebar = page.getByRole("complementary", { name: "Community highlights" });
  await sidebar.getByRole("button", { name: "Follow Sofia Martins" }).click();
  await expectSignupPrompt(page, "follow developers");

  await page.keyboard.press("Escape");
  // Still "Follow": nothing was toggled.
  await expect(sidebar.getByRole("button", { name: "Follow Sofia Martins" })).toBeVisible();

  // The Explore card for the same developer behaves the same way.
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Explore" }).click();
  const card = page.getByRole("main").getByRole("listitem").filter({ hasText: "Sofia Martins" }).first();
  await card.getByRole("button", { name: "Follow Sofia Martins" }).click();
  await expectSignupPrompt(page, "follow developers");
});

test("the sign-up prompt offers account links and closes on Escape", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("region", { name: "Feed" })
    .getByRole("article")
    .first()
    .getByRole("button", { name: /like post/i })
    .click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link", { name: "Create account" })).toHaveAttribute(
    "href",
    "/register"
  );
  await expect(dialog.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("the post menu opens with the keyboard and its profile link navigates", async ({ page }) => {
  await page.goto("/");
  // Mei's post is bookmarked in the data, so the menu offers to remove it.
  const trigger = page.getByRole("button", { name: "More options for Mei Lin's post" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Remove bookmark" })).toBeFocused();
  await page.getByRole("menuitem", { name: "View Mei's profile" }).click();
  await expect(page).toHaveURL("/developers/meilin.dev");
});

test("removing a bookmark from the menu prompts sign-up for a visitor", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "More options for Mei Lin's post" }).click();
  await page.getByRole("menuitem", { name: "Remove bookmark" }).click();
  await expectSignupPrompt(page, "save posts");
});
