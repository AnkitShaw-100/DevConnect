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

test("a visitor can write a post, but posting it opens the sign-up prompt", async ({ page }) => {
  const writes = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/") writes.push(request.url());
  });
  await page.goto("/");
  const form = page.getByRole("form", { name: "Create a post" });
  const box = form.getByRole("textbox", { name: "Write a post" });
  const post = form.getByRole("button", { name: "Post", exact: true });
  await expect(form.locator('[data-slot="avatar"] svg')).toBeVisible(); // default picture
  await expect(post).toBeDisabled();

  await box.fill("My first post");
  await post.click();
  await expectSignupPrompt(page, "share your post");
  await page.keyboard.press("Escape");
  await expect(box).toHaveValue("My first post");
  await expect(page.getByRole("article").filter({ hasText: "My first post" })).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("a visitor who tries to attach something gets the sign-up prompt", async ({ page }) => {
  await page.goto("/");
  const form = page.getByRole("form", { name: "Create a post" });
  for (const [button, action] of [
    ["Add images", "add images"],
    ["Add a video", "add a video"],
    ["Add a GIF", "add a GIF"],
  ]) {
    await form.getByRole("button", { name: button }).click();
    await expectSignupPrompt(page, action);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("a visitor's Following tab invites them to join", async ({ page }) => {
  await page.goto("/");
  const tabs = page.getByRole("group", { name: "Choose a feed" });
  await expect(tabs.getByRole("button", { name: "For you" })).toHaveAttribute("aria-pressed", "true");
  await tabs.getByRole("button", { name: "Following" }).click();
  await expect(page.getByText("Follow people you like")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/register");
  await expect(daniel(page)).toBeHidden();

  await tabs.getByRole("button", { name: "For you" }).click();
  await expect(daniel(page)).toBeVisible();
});
