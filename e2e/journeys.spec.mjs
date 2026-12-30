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
import { runtimeDatabaseUrl } from "../src/lib/pooler-url.js";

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
    const client = new pg.Client({ connectionString: runtimeDatabaseUrl(process.env.DATABASE_URL) });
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

test("chat: a message that lands just before you send yours still shows up", async () => {
  const say = async (page, text) => {
    await page.getByPlaceholder("Write a message…").fill(text);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("main").getByText(text).last()).toBeVisible();
  };
  // Ann's thread hasn't checked for new messages when Ben's is saved.
  const polls = "**/api/conversations/*/messages**";
  await annPage.route(polls, (route) => route.abort());
  await say(benPage, "Sent first");
  await say(annPage, "Sent second");
  await expect(annPage.getByRole("main").getByText("Sent first")).toHaveCount(0);
  await expect(annPage.getByText("Connection lost. Trying again…")).toBeVisible();

  await annPage.unroute(polls);
  const lines = annPage.getByRole("main").getByText(/^Sent (first|second)$/);
  await expect(lines).toHaveText(["Sent first", "Sent second"], { timeout: 15_000 });
  await expect(annPage.getByText("Connection lost. Trying again…")).toHaveCount(0);
});

test("chat: a failed send or load says so, and never replaces the page", async () => {
  const lost = (route) => (route.request().method() === "POST" ? route.abort() : route.fallback());
  await annPage.route("**/messages", lost);
  const box = annPage.getByPlaceholder("Write a message…");
  await box.fill("Is this lost?");
  await annPage.getByRole("button", { name: "Send message" }).click();
  await expect(annPage.getByRole("main").getByRole("alert")).toContainText("Couldn't reach DevConnect");
  await expect(box).toHaveValue("Is this lost?");
  await annPage.unroute("**/messages", lost);

  const polls = "**/api/conversations/*/messages**";
  await annPage.route(polls, (route) => route.fulfill({ status: 500, json: {} }));
  await open(annPage, "/messages");
  await annPage.getByRole("main").getByRole("button", { name: ben.name }).click();
  await expect(annPage.getByText("Couldn't load the messages. Trying again…")).toBeVisible();
  await expect(annPage.getByText("No messages yet")).toHaveCount(0);
  await annPage.unroute(polls);
  await expect(annPage.getByRole("main").getByText("Hello from Ben").last()).toBeVisible({ timeout: 15_000 });
});

test("a server hiccup never makes a signed-in person look signed out", async () => {
  const signUp = panel(annPage).locator("xpath=..").getByRole("link", { name: "Sign up" });
  const account = annPage.getByRole("button", { name: "Account menu" }).filter({ visible: true });
  await annPage.route("**/api/me", (route) => route.fulfill({ status: 500, json: {} }));
  const refused = annPage.waitForResponse("**/api/me");
  await open(annPage, "/");
  await refused;
  await expect(annPage.getByRole("heading", { name: /Welcome back/ })).toBeAttached();
  await expect(signUp).toHaveCount(0);
  await annPage.unroute("**/api/me");
  await annPage.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(account).toBeVisible({ timeout: 15_000 });
  await expect(signUp).toHaveCount(0);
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
  await post.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(post.getByRole("listitem").filter({ hasText: "Nice one" })).toBeVisible();

  // Still there after a reload, with real counts.
  await open(benPage, `/developers/${ann.username}`);
  await expect(post.getByRole("button", { name: "Unlike post" })).toContainText("1");
  await expect(post.getByRole("button", { name: "Show comments (1)" })).toBeVisible();
});

test("post page: open, like and comment there, and the numbers match everywhere", async ({ browser }) => {
  const content = `Journey post ${tag}`;
  await open(benPage, `/developers/${ann.username}`);
  const post = benPage.getByRole("main").getByRole("article").filter({ hasText: content });
  await expect(post.getByRole("button", { name: "Unlike post" })).toHaveText("1");
  await post.getByText(content).click({ force: true }); // the link covers the card
  await expect(benPage).toHaveURL(/\/posts\/[\w-]+$/);
  const url = new URL(benPage.url()).pathname;
  await expect(benPage.getByRole("heading", { level: 1, name: "Post" })).toBeVisible();

  // The thread is already open; the comment button goes to the box.
  await expect(post.getByText("Nice one")).toBeVisible();
  await post.getByRole("button", { name: "Write a comment (1)" }).click();
  const box = post.getByRole("textbox", { name: "Write a comment" });
  await expect(box).toBeFocused();
  await box.fill("From the post page");
  await post.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(post.getByRole("button", { name: "Write a comment (2)" })).toBeVisible();
  await post.getByRole("button", { name: "Unlike post" }).click();
  await expect(post.getByRole("button", { name: "Like post" })).toBeEnabled();

  await benPage.getByRole("button", { name: "Back" }).click();
  await expect(benPage).toHaveURL(`/developers/${ann.username}`);
  await expect(post.getByRole("button", { name: "Like post" })).toHaveText("0");
  await expect(post.getByRole("button", { name: "Show comments (2)" })).toBeVisible();

  // Ann's notification leads to the post.
  await open(annPage, "/notifications");
  await annPage.getByRole("main").getByRole("link", { name: content }).first().click();
  await expect(annPage).toHaveURL(new RegExp(`${url}(#comment-[\\w-]+)?$`));
  await expect(annPage.getByRole("main").getByText("From the post page")).toBeVisible();

  // Someone who isn't signed in can read a shared link, and joining is offered.
  const visitor = await (await browser.newContext()).newPage();
  await open(visitor, url);
  const shared = visitor.getByRole("main").getByRole("article");
  await expect(shared.getByText("From the post page")).toBeVisible();
  await shared.getByRole("button", { name: "Like post" }).click();
  await expect(visitor.getByRole("dialog")).toContainText("Sign up to like posts.");
  await visitor.keyboard.press("Escape");
  await shared.getByRole("textbox", { name: "Write a comment" }).fill("Hi");
  await shared.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(visitor.getByRole("dialog")).toContainText("Sign up to comment.");
  await visitor.context().close();
});

test("visitors: a new post and its author are visible without an account", async ({ browser }) => {
  const id = `vis${tag}`;
  await query(
    `INSERT INTO "Post" (id, "authorId", content, "updatedAt") VALUES ($1, $2, 'Hello visitors', now())`,
    [id, ann.id]
  );
  const visitor = await (await browser.newContext()).newPage();
  try {
    await open(visitor, "/");
    const card = visitor.getByRole("main").getByRole("article").filter({ hasText: "Hello visitors" });
    await expect(card).toBeVisible();
    await card.getByRole("link", { name: ann.name }).click();
    await expect(visitor).toHaveURL(`/developers/${ann.username}`);
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(ann.name);
    // Never the email address, anywhere in what the browser received.
    expect(await visitor.content()).not.toContain("@e2e.test");
    const community = await (await visitor.request.get("/api/community")).text();
    expect(community).not.toMatch(/email|password|@e2e\.test/i);
  } finally {
    await visitor.context().close();
    await query('DELETE FROM "Post" WHERE id = $1', [id]);
  }
});

test("likes: like a post and a comment, and take it back", async () => {
  const content = `Journey post ${tag}`;
  await open(benPage, `/developers/${ann.username}`);
  const post = benPage.getByRole("main").getByRole("article").filter({ hasText: content });
  await post.getByText(content).click({ force: true });
  await expect(benPage).toHaveURL(/\/posts\//);

  await post.getByRole("button", { name: "Like post" }).hover();
  await post.getByRole("button", { name: "Like post" }).click();
  await expect(post.getByRole("button", { name: "Unlike post" })).toBeEnabled();
  await expect(benPage.getByRole("dialog")).toHaveCount(0); // a heart, with no menu of reactions

  const comment = post.getByRole("listitem").filter({ hasText: "Nice one" });
  await comment.getByRole("button", { name: /^Like .*'s comment$/ }).click();
  const unlike = comment.getByRole("button", { name: /^Unlike .*'s comment$/ });
  await expect(unlike).toHaveText("1");

  // Saved: read it back until it has arrived, then take both back.
  await expect(async () => {
    await open(benPage, new URL(benPage.url()).pathname);
    await expect(unlike).toHaveText("1", { timeout: 2000 });
  }).toPass();
  await unlike.click();
  await expect(comment.getByRole("button", { name: /^Like .*'s comment$/ })).toHaveText("");
  await post.getByRole("button", { name: "Unlike post" }).click();
  await expect(post.getByRole("button", { name: "Like post" })).toBeEnabled();
});

test("your own comment: edit it, with no reply button; nobody else can edit it", async () => {
  await open(benPage, `/developers/${ann.username}`);
  const content = `Journey post ${tag}`;
  const post = benPage.getByRole("main").getByRole("article").filter({ hasText: content });
  await post.getByText(content).click({ force: true });
  await expect(benPage).toHaveURL(/\/posts\//);
  const mine = post.getByRole("listitem").filter({ hasText: "From the post page" }).last();
  await expect(mine.getByRole("button", { name: /^Reply to/ })).toHaveCount(0);

  const startEdit = async () => {
    await post.getByRole("button", { name: "Comment options" }).last().click();
    await benPage.getByRole("menuitem", { name: "Edit" }).click();
  };
  // An empty box can't be saved, and Escape keeps the text.
  await startEdit();
  const box = post.getByRole("textbox", { name: "Edit your comment" });
  await expect(box).toHaveValue("From the post page");
  await expect(box).toBeFocused();
  await box.fill("");
  await expect(post.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await box.press("Escape");
  await expect(mine).toBeVisible();

  await startEdit();
  await box.fill("Edited comment");
  await post.getByRole("button", { name: "Save", exact: true }).click();
  await expect(box).toHaveCount(0);
  await expect(post.getByText("Edited comment")).toBeVisible();
  const url = new URL(benPage.url()).pathname;
  await open(benPage, url);
  await expect(post.getByText("Edited comment")).toBeVisible();

  // Ann wrote the post, but not the comment: she can answer it, not change it.
  await open(annPage, url);
  const seen = annPage.getByRole("main").getByRole("listitem").filter({ hasText: "Edited comment" }).last();
  await expect(seen.getByRole("button", { name: /^Reply to/ })).toBeVisible();
  await expect(seen.getByRole("button", { name: "Comment options" })).toHaveCount(0);
});

test("replies: answer any comment, get told, and keep replies when a comment goes", async () => {
  const content = `Journey post ${tag}`;
  await open(annPage, "/profile");
  const annPost = annPage.getByRole("main").getByRole("article").filter({ hasText: content });
  await annPost.getByText(content).click({ force: true });
  await expect(annPage).toHaveURL(/\/posts\//);
  const url = new URL(annPage.url()).pathname;

  const reply = async (scope, to, name, text) => {
    await scope.getByRole("listitem").filter({ hasText: to }).last()
      .getByRole("button", { name: `Reply to ${name}'s comment` }).first().click();
    await scope.getByRole("textbox", { name: `Reply to ${name}` }).fill(text);
    await scope.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(scope.getByRole("list", { name: "Replies" }).getByText(text)).toBeVisible();
  };
  // An emoji from the picker lands in the box, for a comment and for a reply.
  const addEmoji = async (scope, box) => {
    await box.fill("Hi ");
    await scope.getByRole("button", { name: "Add emoji" }).click();
    const picker = annPage.locator("em-emoji-picker");
    await picker.locator("input").fill("tada");
    await picker.getByRole("button", { name: "🎉" }).first().click();
    await expect(box).toHaveValue("Hi 🎉");
    await expect(box).toBeFocused();
    await box.fill("");
  };
  await addEmoji(annPost.locator("form").first(), annPost.getByRole("textbox", { name: "Write a comment" }));
  const first = annPost.getByRole("listitem").filter({ hasText: "Nice one" }).last();
  await first.getByRole("button", { name: /^Reply to/ }).click();
  await addEmoji(first, first.getByRole("textbox", { name: /^Reply to/ }));
  await first.getByRole("button", { name: "Cancel" }).click();

  await reply(annPost, "Nice one", ben.name, "Thanks a lot");

  // Ben's notification opens the post at the reply; he answers that reply.
  await open(benPage, "/notifications");
  await expect(benPage.getByRole("main").getByText("replied to your comment")).toBeVisible();
  await benPage.getByRole("main").getByRole("listitem").filter({ hasText: "replied to your comment" })
    .getByRole("link", { name: content }).click();
  await expect(benPage).toHaveURL(new RegExp(`${url}#comment-`));
  const benPost = benPage.getByRole("main").getByRole("article").filter({ hasText: content });
  await reply(benPost, "Thanks a lot", ann.name, "Any time");
  await expect(benPost.getByRole("listitem").filter({ hasText: "Any time" }).last()).toContainText(`@${ann.username}`);

  // Ben deletes the first comment: the replies stay under a placeholder.
  await benPost.getByRole("listitem").filter({ hasText: "Nice one" }).first()
    .getByRole("button", { name: "Comment options" }).first().click();
  await benPage.getByRole("menuitem", { name: "Delete" }).click();
  await expect(benPost.getByText("This comment was deleted.")).toBeVisible();
  await expect(benPost.getByText("Nice one")).toHaveCount(0);
  await expect(benPost.getByText("Thanks a lot")).toBeVisible();
  await open(annPage, url);
  await expect(annPost.getByText("This comment was deleted.")).toBeVisible();
  await expect(annPost.getByText("Any time")).toBeVisible();
});

test("For you: liking a post brings more on its topic, with the reason shown", async () => {
  const topic = `t${tag}`;
  for (const text of [`First on #${topic}`, `Second on #${topic}`]) {
    await open(annPage, "/");
    await annPage.getByRole("textbox", { name: "Write a post" }).fill(text);
    await annPage.getByRole("button", { name: "Post", exact: true }).click();
    await expect(annPage.getByRole("article").filter({ hasText: text })).toBeVisible();
  }
  // Ben doesn't follow Ann, so only the topic can be the reason.
  await query(`DELETE FROM "Follow" WHERE "followerId" = $1 AND "followingId" = $2`, [ben.id, ann.id]);
  await open(benPage, "/");
  const feed = benPage.getByRole("main").getByRole("region", { name: "Feed" });
  const second = feed.getByRole("article").filter({ hasText: `Second on #${topic}` });
  await expect(second).toBeVisible();
  await expect(second.getByText("Because you like")).toHaveCount(0);

  const first = feed.getByRole("article").filter({ hasText: `First on #${topic}` });
  await first.getByRole("button", { name: "Like post" }).click();
  await expect(first.getByRole("button", { name: "Unlike post" })).toBeEnabled();
  await open(benPage, "/");
  await expect(second.getByText(`Because you like ${topic}`)).toBeVisible();
});

test("Edit profile: cancelling forgets the edits, mistakes are shown, saving keeps them", async () => {
  await open(annPage, "/profile");
  const openDialog = () => annPage.getByRole("button", { name: "Edit profile" }).click();
  const dialog = annPage.getByRole("dialog", { name: "Edit profile" });
  const box = (name) => dialog.getByRole(name === "Role" ? "combobox" : "textbox", { name, exact: true });

  await openDialog();
  await box("Bio").fill("Never saved");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await openDialog();
  await expect(box("Bio")).toHaveValue("");

  await box("Name").fill("  ");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Required.");

  await box("Name").fill(ann.name);
  await box("Bio").fill("I build things");
  await box("Role").fill("Gardener");
  await box("City").fill("Pune");
  await box("Country").fill("India");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  const main = annPage.getByRole("main");
  for (const text of ["I build things", "Gardener", "Pune, India"]) {
    await expect(main.getByText(text, { exact: true })).toBeVisible();
  }
});

test("For you: posts seen and opened are noted once, and Load more never repeats a post", async ({ browser }) => {
  // More posts than one page, by someone Ben can't have seen anything from. A few
  // days old: newer ones would push the sample posts off the visitors' home
  // page, which other tests are looking at.
  const eve = { id: randomUUID(), username: `e2e_eve_${tag}` };
  await query(
    `INSERT INTO "User" (id, username, email, name, role, bio, location, "avatarColor", "updatedAt")
     VALUES ($1, $2, $2 || '@e2e.test', 'Eve', 'Developer', '', '', 'bg-sky-100 text-sky-700', now())`,
    [eve.id, eve.username]
  );
  try {
    await query(
      `INSERT INTO "Post" (id, "authorId", content, "createdAt", "updatedAt")
       SELECT $1 || '-' || n, $2, 'Eve post ' || n, now() - interval '3 days', now() FROM generate_series(1, 25) n`,
      [`eve${tag}`, eve.id]
    );
    const rows = async (where) =>
      (await query(`SELECT "postId" FROM "Impression" WHERE "userId" = $1 AND ${where}`, [ben.id])).rows.map((r) => r.postId);

    await open(benPage, "/");
    const feed = benPage.getByRole("main").getByRole("region", { name: "Feed" });
    const top = feed.locator('[data-slot="card"]').first();
    await top.scrollIntoViewIfNeeded();
    const topId = await top.getAttribute("id");
    await expect.poll(() => rows("true"), { timeout: 20_000 }).toContain(topId);

    const cards = feed.getByRole("article");
    await expect(cards).toHaveCount(20);
    await feed.getByRole("button", { name: "Load more" }).click();
    await expect.poll(() => cards.count()).toBeGreaterThan(20);
    const ids = await feed.locator('[data-slot="card"]').evaluateAll((all) => all.map((card) => card.id));
    expect(new Set(ids).size).toBe(ids.length);

    await open(benPage, `/posts/eve${tag}-1`);
    await expect.poll(() => rows('"openedAt" IS NOT NULL'), { timeout: 20_000 }).toContain(`eve${tag}-1`);

    // A visitor gets one page of posts, then an invitation to join.
    const visitor = await (await browser.newContext()).newPage();
    await open(visitor, "/");
    const home = visitor.getByRole("main");
    await expect(home.getByRole("region", { name: "Feed" }).getByRole("article")).toHaveCount(20);
    await expect(home.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/register");
    await visitor.context().close();
  } finally {
    await removeAccounts([eve.id]);
  }
});

test("the impressions address needs a signed-in user and valid ids", async ({ request }) => {
  expect((await request.post("/api/impressions", { data: { seen: ["x"] } })).status()).toBe(401);
  const post = (data) => benPage.request.post("/api/impressions", { data });
  expect((await post({ seen: Array(51).fill("x") })).status()).toBe(400);
  expect((await post({ seen: "x" })).status()).toBe(400);
  expect((await post({ seen: ["not-a-post"] })).status()).toBe(204);
});
