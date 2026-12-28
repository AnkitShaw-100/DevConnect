// Integration tests for Milestone 11: personalized feed + search. Needs a
// migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
//
// Throwaway "m11_" users/posts/tags; cleaned up before and after so seeded data
// stays intact.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import * as follows from "../src/server/services/follows.js";
import { listPersonalizedFeed } from "../src/server/services/feed.js";
import { search } from "../src/server/services/search.js";
import { setInterests } from "../src/server/services/users.js";

let viewer, followed, other;

async function makeUser(suffix) {
  return prisma.user.create({
    data: {
      username: `m11_${suffix}_${Date.now()}`,
      name: `M11 ${suffix}`,
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700",
    },
  });
}

async function cleanup() {
  await prisma.user.deleteMany({ where: { username: { startsWith: "m11_" } } });
  await prisma.tag.deleteMany({ where: { slug: { startsWith: "m11" } } });
}

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  await cleanup();
  [viewer, followed, other] = await Promise.all([
    makeUser("viewer"),
    makeUser("followed"),
    makeUser("other"),
  ]);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

test("personalized feed excludes own posts and ranks follows/interests first", async () => {
  // other authors a post tagged with the viewer's interest, and a plain one.
  const interestPost = await posts.createPost(other, { content: "deep dive on #m11react" });
  const plainPost = await posts.createPost(other, { content: "a plain unrelated #m11misc note" });
  // followed authors a post with no matching tag.
  const followedPost = await posts.createPost(followed, { content: "hello from someone you follow" });
  // viewer's own post must never appear in their feed.
  const ownPost = await posts.createPost(viewer, { content: "my own #m11react post" });

  // viewer follows `followed` and is interested in #m11react.
  await follows.followUser(viewer, followed.username);
  await setInterests(viewer.id, ["m11react"]);

  const freshViewer = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id } });
  const { posts: feed } = await listPersonalizedFeed(freshViewer, { limit: 50 });
  const ids = feed.map((p) => p.id);

  assert.ok(!ids.includes(ownPost.id), "own post excluded");
  assert.ok(ids.includes(interestPost.id) && ids.includes(followedPost.id) && ids.includes(plainPost.id));

  // The interest-tagged and followed posts rank ABOVE the plain one.
  const rankOf = (id) => ids.indexOf(id);
  assert.ok(rankOf(interestPost.id) < rankOf(plainPost.id), "interest post outranks plain");
  assert.ok(rankOf(followedPost.id) < rankOf(plainPost.id), "followed post outranks plain");
});

test("personalized feed paginates by offset", async () => {
  const freshViewer = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id } });
  const first = await listPersonalizedFeed(freshViewer, { offset: 0, limit: 2 });
  assert.equal(first.posts.length, 2);
  assert.equal(first.nextOffset, 2);

  const second = await listPersonalizedFeed(freshViewer, { offset: first.nextOffset, limit: 2 });
  // No overlap between the two pages.
  const overlap = second.posts.filter((p) => first.posts.some((q) => q.id === p.id));
  assert.equal(overlap.length, 0);
});

test("search finds posts by content and tag, and developers by name", async () => {
  await posts.createPost(other, { content: "a very #m11uniquetag discovery about zxqvw" });

  const byContent = await search(viewer, "zxqvw");
  assert.ok(byContent.posts.some((p) => p.content.includes("zxqvw")));

  const byTag = await search(viewer, "m11uniquetag");
  assert.ok(byTag.posts.length >= 1);

  const byDev = await search(viewer, followed.name); // "M11 followed"
  assert.ok(byDev.developers.some((d) => d.username === followed.username));
});

test("search accepts @username and #tag as the UI displays them", async () => {
  const byHandle = await search(viewer, `@${followed.username}`);
  assert.ok(byHandle.developers.some((d) => d.username === followed.username));

  await posts.createPost(other, { content: "tagged #m11signtag" });
  assert.ok((await search(viewer, "#m11signtag")).posts.length >= 1);
  assert.deepEqual(await search(viewer, "@"), { query: "@", posts: [], developers: [] });
});

test("empty search query returns empty results", async () => {
  const empty = await search(viewer, "   ");
  assert.deepEqual(empty, { query: "", posts: [], developers: [] });
});
