// SEO / metadata e2e (Milestone 13). Runs logged OUT — crawlers are never
// signed in, so these assert what a crawler actually sees on the public pages.
import { test, expect } from "./fixtures.mjs";

test("robots.txt allows crawling, blocks private routes, points to the sitemap", async ({ page }) => {
  const res = await page.request.get("/robots.txt");
  expect(res.ok()).toBeTruthy();
  const body = await res.text();
  expect(body).toContain("User-Agent: *");
  expect(body).toMatch(/Sitemap:\s*https?:\/\/\S+\/sitemap\.xml/);
  expect(body).toContain("Disallow: /api/");
  expect(body).toContain("Disallow: /notifications");
});

test("sitemap.xml lists public routes and the profiles of people who posted", async ({ page }) => {
  const res = await page.request.get("/sitemap.xml");
  expect(res.ok()).toBeTruthy();
  const xml = await res.text();
  expect(xml).toContain("<urlset");
  expect(xml).toContain("/explore");
  expect(xml).toContain("/developers/priyacodes");
  expect(xml).not.toContain("/developers/sofiabuilds"); // hasn't posted
  // Private routes must NOT be in the sitemap.
  expect(xml).not.toContain("/notifications");
});

test("home exposes Open Graph, Twitter and WebSite structured data", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("DevConnect");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /og-default\.png/);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");

  const lds = await page.locator('script[type="application/ld+json"]').allTextContents();
  const website = lds.find((t) => t.includes('"@type":"WebSite"'));
  expect(website, "WebSite JSON-LD present").toBeTruthy();
  expect(website).toContain('"SearchAction"');
});

test("developer profile has a per-person title and Person structured data", async ({ page }) => {
  await page.goto("/developers/priyacodes");
  await expect(page).toHaveTitle(/Priya Raman .*·\s*DevConnect/);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "profile");

  const lds = await page.locator('script[type="application/ld+json"]').allTextContents();
  const person = lds.find((t) => t.includes('"@type":"Person"'));
  expect(person, "Person JSON-LD present").toBeTruthy();
  expect(person).toContain("Priya Raman");
  expect(person).toContain('"jobTitle"');
});

test("the title template applies to child pages", async ({ page }) => {
  await page.goto("/explore");
  await expect(page).toHaveTitle("Explore · DevConnect");
});
