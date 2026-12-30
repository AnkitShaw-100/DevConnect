import { test, expect } from "./fixtures.mjs";

// Milestone 18: a logged-out visitor sees the real posts, but every interaction
// opens the sign-up prompt and changes nothing. Tests with signed-in people run
// at the same time, so posts are found by author, not by place.
const feed = (page) => page.getByRole("region", { name: "Feed" });
const daniel = (page) => feed(page).getByRole("article", { name: "Post by Daniel Okafor" });

async function expectSignupPrompt(page, action) {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Join DevConnect" })).toBeVisible();
  await expect(dialog).toContainText(`Sign up to ${action}.`);
  await expect(dialog.getByRole("link", { name: "Create account" })).toBeVisible();
}

test("the feed shows real like counts, and nothing as liked or saved by a visitor", async ({ page }) => {
  await page.goto("/");
  await expect(daniel(page).getByRole("button", { name: "Like post" })).toHaveText(/^[1-9]\d*$/);
  await expect(daniel(page).getByRole("button", { name: "Save to bookmarks" })).toBeVisible();
  await expect(feed(page).getByRole("button", { name: /Unlike post|Remove bookmark/ })).toHaveCount(0);
});

test("liking a post opens the sign-up prompt and changes nothing", async ({ page }) => {
  await page.goto("/");
  const like = daniel(page).getByRole("button", { name: "Like post" });
  const count = await like.textContent();

  await like.click();
  await expectSignupPrompt(page, "like posts");

  await page.keyboard.press("Escape");
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await expect(like).toHaveText(count);
});

test("following a developer opens the sign-up prompt and changes nothing", async ({ page }) => {
  await page.goto("/developers/lenaf");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Follow Lena Fischer" }).click();
  await expectSignupPrompt(page, "follow developers");

  await page.keyboard.press("Escape");
  // Still "Follow": nothing was toggled.
  await expect(main.getByRole("button", { name: "Follow Lena Fischer" })).toBeVisible();
});

test("there is no composer for a logged-out visitor", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Post", exact: true })).toHaveCount(0);
});
