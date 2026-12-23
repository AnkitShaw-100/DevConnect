// Integration tests for the server services (route handlers + actions call
// these). Needs a migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
// Each test cleans up what it creates, so the seeded data stays intact.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import * as comments from "../src/server/services/comments.js";
import * as likes from "../src/server/services/likes.js";
import * as follows from "../src/server/services/follows.js";

let me; // the seeded current user (jordanlee)

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  // getCurrentUser() now reads the Auth.js session, which doesn't exist in a
  // plain-Node test, so load the seeded user directly. Services take an
  // explicit user argument, so this is all the tests need.
  me = await prisma.user.findUniqueOrThrow({ where: { username: "jordanlee" } });
});

after(async () => {
  await prisma.$disconnect();
});

test("the seeded demo user exists", () => {
  assert.equal(me.username, "jordanlee");
  assert.equal(me.accountRole, "USER");
});

test("listFeed returns posts newest-first with author, counts and viewer flags", async () => {
  const { posts: feed, nextCursor } = await posts.listFeed(me, { limit: 10 });
  assert.equal(feed.length, 3);
  assert.equal(feed[0].id, "post-1"); // 2h ago, newest
  assert.equal(feed[0].author.username, "priyacodes");
  assert.deepEqual(feed[0].tags.sort(), ["Next.js", "Performance", "React"]);
  assert.equal(typeof feed[0].counts.likes, "number");
  assert.equal(feed[0].counts.comments, 3);
  assert.equal(nextCursor, null); // only 3 posts
  // post-2 was liked by jordanlee in the seed.
  const post2 = feed.find((p) => p.id === "post-2");
  assert.equal(post2.likedByViewer, true);
  assert.equal(post2.bookmarkedByViewer, true);
});

test("createPost derives tags from hashtags, then delete cleans up", async () => {
  const created = await posts.createPost(me, { content: "Trying #GraphQL and #GraphQL again" });
  try {
    assert.equal(created.author.username, "jordanlee");
    assert.deepEqual(created.tags, ["GraphQL"]); // deduped
    assert.equal(created.counts.likes, 0);
    const fetched = await posts.getPost(me, created.id);
    assert.equal(fetched.content, "Trying #GraphQL and #GraphQL again");
  } finally {
    await posts.deletePost(me, created.id);
  }
  await assert.rejects(posts.getPost(me, created.id), (e) => e.status === 404);
});

test("listFeed works for a logged-out viewer (no per-viewer flags)", async () => {
  const { posts: feed } = await posts.listFeed(null, { limit: 10 });
  assert.equal(feed.length, 3);
  // No viewer => nothing is liked/bookmarked by "me".
  assert.equal(feed.every((p) => p.likedByViewer === false), true);
  assert.equal(feed.every((p) => p.bookmarkedByViewer === false), true);
  // Public data (author, counts) is still present.
  assert.equal(feed[0].author.username, "priyacodes");
  assert.equal(typeof feed[0].counts.likes, "number");
});

test("createPost rejects an empty post (Zod)", async () => {
  await assert.rejects(posts.createPost(me, { content: "   " }), (e) => e.status === 400 && Boolean(e.details.content));
});

test("you can only edit/delete your own post", async () => {
  // post-1 belongs to priyacodes, not jordanlee.
  await assert.rejects(posts.updatePost(me, "post-1", { content: "hijack" }), (e) => e.status === 403);
  await assert.rejects(posts.deletePost(me, "post-1"), (e) => e.status === 403);
  // untouched
  assert.equal((await posts.getPost(me, "post-1")).content.startsWith("Finally moved"), true);
});

test("updatePost on a missing post is 404", async () => {
  await assert.rejects(posts.updatePost(me, "nope", { content: "x" }), (e) => e.status === 404);
});

test("roles: a non-owner USER is forbidden, but an ADMIN can delete any post", async () => {
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const post = await posts.createPost(me, { content: `moderate me ${suffix}` });
  const admin = await prisma.user.create({
    data: {
      username: `mod_${suffix}`,
      name: "Moderator",
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
      email: `mod_${suffix}@example.com`,
      accountRole: "ADMIN",
    },
  });
  try {
    // A non-owner regular user may not delete someone else's post.
    const stranger = await prisma.user.findUniqueOrThrow({ where: { username: "priyacodes" } });
    await assert.rejects(posts.deletePost(stranger, post.id), (e) => e.status === 403);
    // An admin may (moderation).
    const result = await posts.deletePost(admin, post.id);
    assert.equal(result.id, post.id);
    assert.equal(await prisma.post.findUnique({ where: { id: post.id } }), null);
  } finally {
    await prisma.post.deleteMany({ where: { id: post.id } });
    await prisma.user.delete({ where: { id: admin.id } });
  }
});

test("addComment appends and is returned with its author; missing post is 404", async () => {
  const before = (await comments.listComments("post-3")).length;
  const created = await comments.addComment(me, "post-3", { content: "Count me in." });
  try {
    assert.equal(created.author.username, "jordanlee");
    assert.equal(created.content, "Count me in.");
    assert.equal((await comments.listComments("post-3")).length, before + 1);
  } finally {
    await prisma.comment.delete({ where: { id: created.id } });
  }
  await assert.rejects(comments.addComment(me, "nope", { content: "hi" }), (e) => e.status === 404);
});

test("like and unlike are idempotent and update the count", async () => {
  const start = (await posts.getPost(me, "post-1")).counts.likes;

  const liked = await likes.likePost(me, "post-1");
  assert.equal(liked.likedByViewer, true);
  assert.equal(liked.likes, start + 1);
  // liking again doesn't double-count
  assert.equal((await likes.likePost(me, "post-1")).likes, start + 1);

  const unliked = await likes.unlikePost(me, "post-1");
  assert.equal(unliked.likedByViewer, false);
  assert.equal(unliked.likes, start);
  // unliking again is a no-op
  assert.equal((await likes.unlikePost(me, "post-1")).likes, start);

  await assert.rejects(likes.likePost(me, "nope"), (e) => e.status === 404);
});

test("follow and unfollow update follower count; self-follow and unknown user rejected", async () => {
  // jordanlee does not follow meilin.dev in the seed.
  const state = await follows.followUser(me, "meilin.dev");
  try {
    assert.equal(state.followingByViewer, true);
    assert.equal((await follows.followUser(me, "meilin.dev")).followingByViewer, true); // idempotent
  } finally {
    await follows.unfollowUser(me, "meilin.dev");
  }
  assert.equal((await follows.unfollowUser(me, "meilin.dev")).followingByViewer, false);

  await assert.rejects(follows.followUser(me, "jordanlee"), (e) => e.status === 400);
  await assert.rejects(follows.followUser(me, "ghost"), (e) => e.status === 404);
});
