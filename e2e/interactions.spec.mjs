import { test, expect } from "./fixtures.mjs";

// Milestone 18: a logged-out visitor sees the public feed with its seeded
// state, but every interaction opens the sign-up prompt instead of mutating
// anything locally.
const feed = (page) => page.getByRole("region", { name: "Feed" });

async function expectSignupPrompt(page, action) {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Join DevConnect" })).toBeVisible();
  await expect(dialog).toContainText(`Sign up to ${action}.`);
  await expect(dialog.getByRole("link", { name: "Create account" })).toBeVisible();
}

test("the feed renders its seeded like state", async ({ page }) => {
  await page.goto("/");
  const first = feed(page).getByRole("article").first().getByRole("button", { name: /like post/i });
  await expect(first).toHaveAttribute("aria-pressed", "false");
  await expect(first).toHaveText("128");

  const second = feed(page).getByRole("article").nth(1).getByRole("button", { name: /like post/i });
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(second).toHaveText("342");
});

test("liking a post opens the sign-up prompt and changes nothing", async ({ page }) => {
  await page.goto("/");
  const like = feed(page).getByRole("article").first().getByRole("button", { name: /like post/i });

  await like.click();
  await expectSignupPrompt(page, "like posts");

  await page.keyboard.press("Escape");
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await expect(like).toHaveText("128");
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
