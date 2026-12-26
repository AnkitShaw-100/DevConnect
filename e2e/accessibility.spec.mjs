import { test, expect } from "./fixtures.mjs";

const feed = (page) => page.getByRole("region", { name: "Feed" });

test("the first Tab reaches a skip link that jumps to the main content", async ({ page }) => {
  await page.goto("/explore");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible(); // visible while focused, hidden otherwise

  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  // The next Tab continues inside the main content, past the navbar and sidebar.
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.querySelector("main").contains(document.activeElement))).toBe(true);
});

test("the sign-up prompt is labelled and moves focus into the dialog", async ({ page }) => {
  await page.goto("/");
  await feed(page).getByRole("article").first().getByRole("button", { name: /like post/i }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Join DevConnect" })).toBeVisible();

  // Focus is moved into the dialog (focus trap).
  await expect
    .poll(() =>
      page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        return Boolean(d && d.contains(document.activeElement));
      })
    )
    .toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("the comment box is labelled and focused when comments open", async ({ page }) => {
  await page.goto("/");
  const priya = feed(page).getByRole("article", { name: "Post by Priya Raman" });
  await priya.getByRole("button", { name: "Show comments (3)" }).click();
  const box = priya.getByRole("region", { name: "Comments" }).getByRole("textbox", { name: "Write a comment" });
  await expect(box).toBeFocused();
});

test("menu items show a visible outline when focused with the keyboard", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "More options for Priya Raman's post" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const item = page.getByRole("menuitem", { name: "Bookmark post" });
  await expect(item).toBeFocused();
  await expect(item).toHaveCSS("outline-style", "solid");
  await expect(item).toHaveCSS("outline-width", "2px");
});

test("public pages expose a main landmark and a single level-1 heading", async ({ page }) => {
  for (const url of ["/", "/explore"]) {
    await page.goto(url);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  }
});

test("every button and link has an accessible name", async ({ page }) => {
  for (const url of ["/", "/explore", "/login", "/developers/priyacodes"]) {
    await page.goto(url);
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll("a[href], button")]
        .filter((el) => el.offsetParent !== null) // rendered
        .filter((el) => !el.closest("[aria-hidden='true']"))
        .filter((el) => {
          const label = el.getAttribute("aria-label") || el.textContent || el.title;
          return !label.trim();
        })
        .map((el) => el.outerHTML.slice(0, 80))
    );
    expect(unnamed, `unnamed controls on ${url}`).toEqual([]);
  }
});
