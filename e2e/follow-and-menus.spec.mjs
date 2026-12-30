import { test, expect } from "./fixtures.mjs";

// Milestone 18: logged out. Following prompts sign-up from every surface.
async function expectSignupPrompt(page, action) {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Join DevConnect" })).toBeVisible();
  await expect(dialog).toContainText(`Sign up to ${action}.`);
}

test("following a developer opens the sign-up prompt from any surface", async ({ page }) => {
  await page.goto("/");
  const sidebar = page.getByRole("complementary", { name: "Community highlights" });
  await sidebar.getByRole("button", { name: "Follow Arjun Mehta" }).click();
  await expectSignupPrompt(page, "follow developers");

  await page.keyboard.press("Escape");
  // Still "Follow": nothing was toggled.
  await expect(sidebar.getByRole("button", { name: "Follow Arjun Mehta" })).toBeVisible();

  // The Explore card for the same developer behaves the same way.
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Explore" }).click();
  const card = page.getByRole("main").getByRole("listitem").filter({ hasText: "Arjun Mehta" }).first();
  await card.getByRole("button", { name: "Follow Arjun Mehta" }).click();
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
