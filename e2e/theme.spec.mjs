import { test, expect } from "./fixtures.mjs";

// Resolves a theme colour token (e.g. "--background") to the browser's
// computed colour string, the same format getComputedStyle returns for any
// element. Comparing raw variable text would depend on how the build
// serialises colours (oklch vs lab), so a probe element is used instead.
function themeColor(page, name) {
  return page.evaluate((variable) => {
    const probe = document.createElement("div");
    probe.style.color = `var(${variable})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);
}

// WCAG relative luminance (0 = black, 1 = white) of any CSS colour string.
// The browser paints the colour onto a canvas and the sRGB pixel is read
// back, so the result doesn't depend on how the colour is serialised
// (lab(), oklch(), rgb(), ...).
function luminance(page, color) {
  return page.evaluate((css) => {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }, color);
}

test("dark theme is on by default", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(
    "dark"
  );
  // The page background is near-black, and text is near-white.
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const bodyText = await page.evaluate(() => getComputedStyle(document.body).color);
  expect(await luminance(page, bodyBg)).toBeLessThan(0.02);
  expect(await luminance(page, bodyText)).toBeGreaterThan(0.9);
});

test("surfaces use the theme tokens", async ({ page }) => {
  await page.goto("/");
  const [background, card] = await Promise.all([
    themeColor(page, "--background"),
    themeColor(page, "--card"),
  ]);

  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bodyBg).toBe(background);

  // Right-rail boxes are cards; the feed is flat rows on the page itself.
  const cardStyle = (locator) =>
    locator.first().evaluate((el) => {
      const { backgroundColor, borderTopLeftRadius, borderBottomWidth } = getComputedStyle(el);
      return [backgroundColor, borderTopLeftRadius === "0px", borderBottomWidth];
    });
  const rail = page.getByRole("complementary", { name: "Community highlights" });
  expect(await cardStyle(rail.locator('[data-slot="card"]'))).toEqual([card, false, "0px"]);
  expect(await cardStyle(page.getByRole("main").locator('[data-slot="card"]'))).toEqual([
    "rgba(0, 0, 0, 0)",
    true,
    "1px",
  ]);
});

test("avatars show only the first letter of the first name", async ({ page }) => {
  await page.goto("/");

  // The feed avatars show each author's first-name initial. (Logged out there
  // is no navbar account avatar — see Milestone 18.)
  const feed = page.getByRole("region", { name: "Feed" });
  for (const [name, letter] of [["Priya Raman", "P"], ["Daniel Okafor", "D"], ["Mei Lin", "M"]]) {
    const post = feed.getByRole("article", { name: `Post by ${name}` });
    await expect(post.locator('[data-slot="avatar-fallback"]')).toHaveText(letter);
  }
  const rail = page.getByRole("complementary", { name: "Community highlights" });
  await expect(rail.locator('[data-slot="avatar-fallback"]')).toHaveCount(5);

  // Every person on the page is a single character. The post box is left out: a
  // visitor has no name, so it shows a person icon (see interactions.spec).
  const letters = await page.locator('[data-slot="avatar-fallback"]:not(form *)').allTextContents();
  expect(letters.length).toBeGreaterThan(5);
  for (const letter of letters) expect(letter).toMatch(/^[A-Z]$/);
});

test("profile and Explore avatars use the first-name letter", async ({ page }) => {
  await page.goto("/developers/dokafor");
  await expect(
    page.getByRole("main").locator('[data-slot="avatar-fallback"]').first()
  ).toHaveText("D");

  await page.goto("/explore");
  const lenaCard = page.getByRole("listitem").filter({ hasText: "Lena Fischer" }).first();
  await expect(lenaCard.locator('[data-slot="avatar-fallback"]')).toHaveText("L");
});

test("the active nav link uses the brand tokens", async ({ page }) => {
  await page.goto("/explore");
  const active = page.getByRole("navigation", { name: "Primary" }).getByRole("link", {
    name: "Explore",
  });
  // toHaveCSS retries, so it isn't fooled by the link being re-rendered
  // during hydration.
  await expect(active).toHaveCSS("color", await themeColor(page, "--brand-soft-foreground"));
});

// Computed background of a throwaway element with the given utility classes,
// for comparing an element against what a token class should produce.
function classBackground(page, className) {
  return page.evaluate((cls) => {
    const probe = document.createElement("div");
    probe.className = cls;
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, className);
}

test("inputs use their intended backgrounds, not the default input tint", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search people" });

  await expect(search).toHaveCSS("background-color", await classBackground(page, "bg-muted"));

  // Focusing the search box switches it to the page background.
  await search.focus();
  await expect(search).toHaveCSS("background-color", await classBackground(page, "bg-background"));
});

test("avatars over a cover banner have one solid colour", async ({ page }) => {
  await page.goto("/developers/dokafor");
  // The big profile avatar overlaps the banner; its fill must be opaque so
  // the banner and the card don't show through as two different shades.
  const fill = await page
    .getByRole("main")
    .locator('[data-slot="avatar-fallback"]')
    .first()
    .evaluate((el) => {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.fillStyle = getComputedStyle(el).backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      return ctx.getImageData(0, 0, 1, 1).data[3]; // alpha 0-255
    });
  expect(fill).toBe(255);
});

test("profile avatar is large and overlaps the banner's bottom edge", async ({ page }) => {
  await page.goto("/developers/priyacodes");
  const avatar = page.getByRole("main").locator('[data-slot="avatar"]').first();
  const banner = page.getByRole("main").locator('[data-slot="profile-banner"]');
  const [a, b] = [await avatar.boundingBox(), await banner.boundingBox()];

  // At least 96px wide (it once stayed at 40px: size="lg" outranked the class).
  expect(a.width).toBeGreaterThanOrEqual(96);
  // Its top half sits on the banner, its bottom half below it.
  const bannerBottom = b.y + b.height;
  expect(a.y).toBeLessThan(bannerBottom);
  expect(a.y + a.height).toBeGreaterThan(bannerBottom);
});

test("the page is three columns with no top bar", async ({ page }) => {
  await page.goto("/");
  const side = page.getByRole("banner");
  const rail = page.getByRole("complementary", { name: "Community highlights" });
  const main = page.getByRole("main");
  for (const item of [
    side.getByRole("link", { name: "DevConnect home" }),
    side.getByRole("navigation", { name: "Primary" }),
    side.getByRole("button", { name: "New post" }),
    side.getByRole("link", { name: "Sign up" }),
    rail.getByRole("searchbox", { name: "Search people" }),
  ]) {
    await expect(item).toBeInViewport({ ratio: 1 });
  }
  const [left, middle, right] = await Promise.all([side, main, rail].map((el) => el.boundingBox()));
  expect(middle.y).toBe(0); // the feed starts at the very top
  expect(left.x + left.width).toBeLessThanOrEqual(middle.x + 1);
  expect(middle.x + middle.width).toBeLessThanOrEqual(right.x + 1);

  // The panel stays put while the feed scrolls, and is icons only when narrower.
  await page.setViewportSize({ width: 1100, height: 500 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const home = side.getByRole("link", { name: "Home", exact: true });
  await expect(home).toBeInViewport({ ratio: 1 });
  expect((await home.boundingBox()).width).toBeLessThan(60);
});
