// A post's own page, for logged-out visitors. journeys.spec.mjs covers it for
// signed-in people.
import { test, expect } from "./fixtures.mjs";

const card = (page) => page.getByRole("main").getByRole("article", { name: "Post by Priya Raman" });

test("clicking a post opens it with its whole thread, and Back returns", async ({ page }) => {
  await page.goto("/");
  // Anywhere on the text: the link covers the card, which Playwright would
  // otherwise report as something in the way (hence force).
  await card(page).getByText("Finally moved our dashboard").click({ force: true });
  await expect(page).toHaveURL("/posts/post-1");
  await expect(page).toHaveTitle(/^Priya Raman: “Finally moved our dashboard.* · DevConnect$/);
  await expect(page.getByRole("heading", { level: 1, name: "Post" })).toBeVisible();
  await expect(card(page).getByRole("region", { name: "Comments" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL("/");
  await expect(card(page)).toBeVisible();
});

test("the keyboard opens a post, and its own controls still work", async ({ page }) => {
  await page.goto("/");
  await card(page).getByRole("button", { name: "Show comments (3)" }).click();
  await expect(card(page).getByRole("region", { name: "Comments" })).toBeVisible();
  await expect(page).toHaveURL("/");
  await card(page).getByRole("link", { name: /^Open post/ }).press("Enter");
  await expect(page).toHaveURL("/posts/post-1");
  await card(page).getByRole("link", { name: "Priya Raman" }).first().click();
  await expect(page).toHaveURL("/developers/priyacodes");
});

test("sharing gives the post's own link", async ({ page }) => {
  await page.goto("/");
  await card(page).getByRole("button", { name: "Share post" }).click();
  await expect(page.getByRole("textbox", { name: "Post link" })).toHaveValue(/\/posts\/post-1$/);
});

test.describe("posts that don't exist", () => {
  test.use({ allowedConsoleErrors: [/Failed to load resource: .*status of 404/] });
  for (const id of ["no-such-post", "%3Cscript%3E"]) {
    test(`/posts/${id} says so`, async ({ page }) => {
      await page.goto(`/posts/${id}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Post not found");
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    });
  }
});
