import { test, expect } from "./fixtures.mjs";

// Milestone 18: logged out. The public feed is fully readable, but any write
// (posting, replying, liking, bookmarking) opens the sign-up prompt. There is
// no composer and no delete for a visitor.
const feed = (page) => page.getByRole("region", { name: "Feed" });
const postBy = (scope, name) => scope.getByRole("article", { name: `Post by ${name}` });

async function expectSignupPrompt(page, action) {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Join DevConnect" })).toBeVisible();
  await expect(dialog).toContainText(`Sign up to ${action}.`);
}

test.describe("reading the public feed", () => {
  test("shows the seeded posts and no composer", async ({ page }) => {
    await page.goto("/");
    await expect(feed(page).getByRole("article")).toHaveCount(3);
    await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveCount(0);
    await expect(postBy(feed(page), "Priya Raman")).toBeVisible();
    await expect(postBy(feed(page), "Mei Lin")).toBeVisible();
  });

  test("comments can be opened and read", async ({ page }) => {
    await page.goto("/");
    const priya = postBy(feed(page), "Priya Raman");
    const toggle = priya.getByRole("button", { name: "Show comments (3)" });

    await toggle.click();
    const comments = priya.getByRole("region", { name: "Comments" });
    await expect(comments.getByRole("listitem")).toHaveCount(3);
    await expect(priya.getByRole("button", { name: "Hide comments (3)" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
  });

  test("the same post shows the same comment count on Explore", async ({ page }) => {
    await page.goto("/explore");
    const priya = postBy(page.getByRole("main"), "Priya Raman");
    await expect(priya.getByRole("button", { name: "Show comments (3)" })).toBeVisible();
  });
});

test.describe("writing anything prompts sign-up", () => {
  test("submitting a comment", async ({ page }) => {
    await page.goto("/");
    const priya = postBy(feed(page), "Priya Raman");
    await priya.getByRole("button", { name: "Show comments (3)" }).click();
    const comments = priya.getByRole("region", { name: "Comments" });

    const box = comments.getByRole("textbox", { name: "Write a comment" });
    await box.fill("Great write-up!");
    await box.press("Control+Enter");

    await expectSignupPrompt(page, "comment");
    // Nothing was added.
    await page.keyboard.press("Escape");
    await expect(comments.getByRole("listitem")).toHaveCount(3);
  });

  test("liking a post", async ({ page }) => {
    await page.goto("/");
    await feed(page).getByRole("article").first().getByRole("button", { name: /like post/i }).click();
    await expectSignupPrompt(page, "like posts");
  });

  test("bookmarking from the post menu", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "More options for Priya Raman's post" }).click();
    await page.getByRole("menuitem", { name: "Bookmark post" }).click();
    await expectSignupPrompt(page, "save posts");
  });
});

test.describe("the post menu for a visitor", () => {
  test("offers Report and a profile link, never Delete", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "More options for Priya Raman's post" }).click();
    await expect(page.getByRole("menuitem", { name: "Report post" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Delete post" })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "View Priya's profile" })).toBeVisible();
  });
});
