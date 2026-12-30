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
  test("shows posts from the database, newest first, and no composer", async ({ page }) => {
    await page.goto("/");
    const names = await feed(page).getByRole("article").evaluateAll((all) => all.map((el) => el.getAttribute("aria-label")));
    const seeded = names.filter((name) => /Priya Raman|Daniel Okafor|Mei Lin/.test(name));
    expect(seeded).toEqual(["Post by Priya Raman", "Post by Daniel Okafor", "Post by Mei Lin"]);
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

  test("the same post shows the same comment count on its topic page", async ({ page }) => {
    await page.goto("/topic?name=React");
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

  test("saving a post", async ({ page }) => {
    await page.goto("/");
    await postBy(feed(page), "Priya Raman").getByRole("button", { name: "Save to bookmarks" }).click();
    await expectSignupPrompt(page, "save posts");
  });

  test("replying to and liking a comment", async ({ page }) => {
    await page.goto("/posts/post-1");
    const comments = page.getByRole("region", { name: "Comments" });
    await comments.getByRole("button", { name: "Like Daniel Okafor's comment" }).click();
    await expectSignupPrompt(page, "like comments");
    await page.keyboard.press("Escape");

    await comments.getByRole("button", { name: "Reply to Daniel Okafor's comment" }).click();
    const box = comments.getByRole("textbox", { name: /reply/i });
    await box.fill("Me too");
    await box.press("Control+Enter");
    await expectSignupPrompt(page, "reply");
  });

  test("the server refuses every write without a session", async ({ request }) => {
    for (const url of ["/api/posts/post-1/likes", "/api/posts/post-1/bookmark", "/api/developers/priyacodes/follow"]) {
      expect((await request.post(url)).status(), url).toBe(401);
    }
    for (const url of ["/api/posts", "/api/posts/post-1/comments"]) {
      expect((await request.post(url, { data: { content: "hi" } })).status(), url).toBe(401);
    }
  });
});

test("a visitor can't edit or delete anything", async ({ page }) => {
  await page.goto("/posts/post-1");
  await expect(page.getByRole("region", { name: "Comments" }).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("button", { name: /options|edit|delete/i })).toHaveCount(0);
});
