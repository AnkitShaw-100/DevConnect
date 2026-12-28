// Whole-feature journeys between two REAL, newly created accounts. The other
// signed-in tests use the seeded demo user, whose data always exists, so they
// missed bugs that only hit real accounts (profile "not found", people missing
// from the chat picker). Accounts are throwaway: created here with a unique
// name and deleted afterwards, which cascades to everything they made.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { test, expect } from "./fixtures.mjs";
import { hashPassword } from "../src/lib/password.js";

test.describe.configure({ mode: "serial", timeout: 120_000 });

const PASSWORD = "journey-password-1";
const tag = randomUUID().slice(0, 8);
const ann = { id: randomUUID(), username: `e2e_ann_${tag}`, name: `Ann ${tag}` };
const ben = { id: randomUUID(), username: `e2e_ben_${tag}`, name: `Ben ${tag}` };

// One short-lived connection per query. The database allows few connections in
// total, so wait and retry when they're all taken: a cleanup that gives up
// would leave the accounts behind.
async function query(sql, values) {
  for (let attempt = 1; ; attempt++) {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    try {
      await client.connect();
      return await client.query(sql, values);
    } catch (error) {
      if (attempt === 10 || !/max clients|too many clients/i.test(error.message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    } finally {
      await client.end().catch(() => {});
    }
  }
}

// Deletes accounts (posts, follows, messages... cascade) and their
// conversations, which don't cascade from their members.
async function removeAccounts(ids) {
  if (ids.length === 0) return;
  await query(
    `DELETE FROM "Conversation" WHERE id IN
       (SELECT "conversationId" FROM "ConversationMember" WHERE "userId" = ANY($1))`,
    [ids]
  );
  await query('DELETE FROM "User" WHERE id = ANY($1)', [ids]);
}

let annPage;
let benPage;

async function signIn(browser, user) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.waitForSelector("html[data-hydrated]", { state: "attached" });
  await page.getByLabel("Email").fill(`${user.username}@e2e.test`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible({ timeout: 30_000 });
  return page;
}

async function open(page, url) {
  await page.goto(url);
  await page.waitForSelector("html[data-hydrated]", { state: "attached" });
}

const panel = (page) => page.getByRole("navigation", { name: "Primary" });
const rail = (page) => page.getByRole("complementary", { name: "Community highlights" });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000); // may have to wait for a free database connection
  // Left behind by an earlier run that was killed before its cleanup.
  const stale = await query(
    `SELECT id FROM "User" WHERE email LIKE 'e2e\\_%@e2e.test' AND "joinedAt" < now() - interval '1 hour'`
  );
  await removeAccounts(stale.rows.map((row) => row.id));

  const passwordHash = await hashPassword(PASSWORD);
  await query(
    `INSERT INTO "User" (id, username, name, role, bio, location, "avatarColor", email, "passwordHash", "updatedAt")
     SELECT id, username, name, 'Developer', '', '', 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
            username || '@e2e.test', $4, now()
     FROM unnest($1::text[], $2::text[], $3::text[]) AS new(id, username, name)`,
    [[ann.id, ben.id], [ann.username, ben.username], [ann.name, ben.name], passwordHash]
  );
  annPage = await signIn(browser, ann);
  benPage = await signIn(browser, ben);
});

test.afterAll(async () => {
  test.setTimeout(120_000);
  await annPage?.context().close();
  await benPage?.context().close();
  await removeAccounts([ann.id, ben.id]);
});

test("Messages: a new user is told to follow someone, and the side cards are out of the way", async () => {
  await open(annPage, "/");
  await expect(rail(annPage)).toBeVisible();

  await panel(annPage).getByRole("link", { name: "Messages" }).click();
  const main = annPage.getByRole("main");
  await expect(main.getByText("You don't follow anyone yet")).toBeVisible();
  await expect(main.getByRole("link", { name: "Find people to follow" })).toHaveAttribute("href", "/explore");
  await expect(rail(annPage)).toBeHidden();

  // The picker finds people, but they must be followed before being messaged.
  await annPage.getByRole("button", { name: "New message" }).click();
  const dialog = annPage.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Search people" }).fill(`@${ben.username}`);
  await expect(dialog.getByRole("button", { name: `Follow ${ben.name}` })).toBeVisible();
  await annPage.keyboard.press("Escape");

  await panel(annPage).getByRole("link", { name: "Home" }).click();
  await expect(rail(annPage)).toBeVisible();
});

test("follow someone from their profile, and it persists", async () => {
  await open(annPage, `/developers/${ben.username}`);
  await expect(annPage.getByRole("heading", { level: 1 })).toHaveText(ben.name);
  await annPage.getByRole("main").getByRole("button", { name: `Follow ${ben.name}` }).click();
  await expect(annPage.locator('[data-stat="Followers"] dd')).toHaveText("1");

  await open(annPage, `/developers/${ben.username}`);
  await expect(annPage.getByRole("main").getByRole("button", { name: `Unfollow ${ben.name}` })).toBeVisible();
});

test("opening Notifications marks them seen, with no button to press", async () => {
  await open(benPage, "/");
  await expect(panel(benPage).getByRole("link", { name: "Notifications, 1 unread" })).toBeVisible();
  await panel(benPage).getByRole("link", { name: "Notifications, 1 unread" }).click();
  await expect(benPage.getByRole("main").getByRole("link", { name: ann.name })).toBeVisible();
  await expect(benPage.getByRole("button", { name: /mark all/i })).toHaveCount(0);
  await expect(panel(benPage).getByRole("link", { name: "Notifications", exact: true })).toBeVisible();

  // And it stays that way after a reload.
  await open(benPage, "/notifications");
  await expect(benPage.getByRole("main").getByRole("link", { name: ann.name })).toBeVisible();
  await expect(benPage.getByRole("main").getByLabel("Unread")).toHaveCount(0);
});

test("tapping the person in Notifications opens their profile", async () => {
  await benPage.getByRole("main").getByRole("link", { name: ann.name }).click();
  await expect(benPage).toHaveURL(`/developers/${ann.username}`);
  await expect(benPage.getByRole("heading", { level: 1 })).toHaveText(ann.name);
});

test("site search finds a person by @username", async () => {
  await open(benPage, `/search?q=${encodeURIComponent(`@${ann.username}`)}`);
  await expect(benPage.getByRole("main").getByRole("link", { name: ann.name })).toBeVisible();
});

test("chat: the picker lists followed people and followers, finds @username, and messages arrive", async () => {
  // Ann follows Ben; Ben hasn't followed back, so he sees her as a follower.
  await open(annPage, "/messages");
  const recommended = (page) => page.getByRole("list", { name: "People you can message" });
  await expect(recommended(annPage).getByRole("button", { name: ben.name })).toContainText("Following");
  await expect(annPage.getByText("You don't follow anyone yet")).toHaveCount(0);
  await annPage.getByRole("button", { name: "New message" }).click();
  await expect(annPage.getByRole("list", { name: "People you follow" }).getByText(ben.name)).toBeVisible();

  await open(benPage, "/messages");
  // One tap on a recommended person opens the chat.
  await recommended(benPage).getByRole("button", { name: ann.name }).click();
  await expect(benPage.getByPlaceholder("Write a message…")).toBeVisible();

  await benPage.getByRole("button", { name: "New message" }).click();
  const dialog = benPage.getByRole("dialog");
  await expect(dialog.getByRole("list", { name: "Follows you" }).getByText(ann.name)).toBeVisible();
  await dialog.getByRole("textbox", { name: "Search people" }).fill(`@${ann.username}`);
  await dialog.getByRole("list", { name: "Search results" }).getByRole("button", { name: ann.name }).click();
  await dialog.getByRole("button", { name: "Start conversation" }).click();

  await benPage.getByPlaceholder("Write a message…").fill("Hello from Ben");
  await benPage.getByRole("button", { name: "Send message" }).click();
  await expect(benPage.getByRole("main").getByText("Hello from Ben").first()).toBeVisible();
  // Now a real chat, so Ann moves from the suggestions to the inbox.
  await expect(
    benPage.getByRole("list", { name: "Conversations" }).getByRole("button", { name: ann.name })
  ).toBeVisible();
  await expect(recommended(benPage)).toHaveCount(0);

  // Seeing the inbox isn't reading the chat: it stays unread until opened.
  await open(annPage, "/messages");
  await expect(panel(annPage).getByRole("link", { name: "Messages, 1 unread" })).toBeVisible();
  await annPage.getByRole("main").getByRole("button", { name: ben.name }).click();
  await expect(panel(annPage).getByRole("link", { name: "Messages", exact: true })).toBeVisible();
  await annPage.getByPlaceholder("Write a message…").fill("Hi Ben");
  await annPage.getByRole("button", { name: "Send message" }).click();
  // Ben's open thread picks up the reply by polling.
  await expect(benPage.getByRole("main").getByText("Hi Ben").first()).toBeVisible({ timeout: 30_000 });
});

test("home: the Following tab and the Post button in the left panel", async () => {
  // Ben follows nobody, so his Following tab is empty while For you isn't.
  await open(benPage, "/");
  const tabs = benPage.getByRole("group", { name: "Choose a feed" });
  await expect(tabs.getByRole("button", { name: "For you" })).toHaveAttribute("aria-pressed", "true");
  await expect(benPage.getByRole("article").first()).toBeVisible();
  await tabs.getByRole("button", { name: "Following" }).click();
  await expect(benPage.getByText("Nothing here yet")).toBeVisible();
  await expect(benPage.getByRole("article")).toHaveCount(0);

  // From another page, Post goes home with the cursor in the composer.
  await panel(benPage).getByRole("link", { name: "Explore" }).click();
  await expect(benPage.getByRole("heading", { level: 1, name: "Explore" })).toBeVisible();
  await expect(panel(benPage).locator('[aria-current="page"]')).toHaveText("Explore");
  await benPage.getByRole("button", { name: "New post" }).click();
  await expect(benPage.getByRole("textbox", { name: "Write a post" })).toBeFocused();
  await expect(benPage).toHaveURL("/");
  await expect(panel(benPage).locator('[aria-current="page"]')).toHaveText("Home");
});

test("posts: a new post is on the author's profile, and others can like and comment on it", async () => {
  const content = `Journey post ${tag}`;
  await open(annPage, "/");
  await annPage.getByRole("textbox", { name: "Write a post" }).fill(content);
  await annPage.getByRole("button", { name: "Post", exact: true }).click();
  await expect(annPage.getByRole("article").filter({ hasText: content })).toBeVisible();
  await open(annPage, "/profile");
  await expect(annPage.getByRole("article").filter({ hasText: content })).toBeVisible();

  await open(benPage, `/developers/${ann.username}`);
  const post = benPage.getByRole("article").filter({ hasText: content });
  await post.getByRole("button", { name: "Like post" }).click();
  await expect(post.getByRole("button", { name: "Unlike post" })).toBeEnabled();
  await post.getByRole("button", { name: "Show comments (0)" }).click();
  await post.getByRole("textbox", { name: "Write a comment" }).fill("Nice one");
  await post.getByRole("button", { name: "Reply" }).click();
  await expect(post.getByRole("listitem").filter({ hasText: "Nice one" })).toBeVisible();

  // Still there after a reload, with real counts.
  await open(benPage, `/developers/${ann.username}`);
  await expect(post.getByRole("button", { name: "Unlike post" })).toContainText("1");
  await expect(post.getByRole("button", { name: "Show comments (1)" })).toBeVisible();
});
