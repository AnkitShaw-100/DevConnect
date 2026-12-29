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
import * as likes from "../src/server/services/likes.js";
import * as follows from "../src/server/services/follows.js";
import { listFollowingFeed, listPersonalizedFeed } from "../src/server/services/feed.js";
import { search } from "../src/server/services/search.js";
import { listPopularTopics, listTopicPosts } from "../src/server/services/topics.js";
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

test("the feed learns from what you like, says why, and stops when you undo it", async () => {
  const learner = await makeUser("learner");
  const [liked, similar, unrelated] = [
    await posts.createPost(other, { content: "getting started with #m11rust" }),
    await posts.createPost(followed, { content: "more about #m11rust" }),
    await posts.createPost(await makeUser("cook"), { content: "my favourite #m11soup" }),
  ];
  const feed = async () => (await listPersonalizedFeed(learner, { limit: 50 })).posts;
  const find = (list, post) => list.find((p) => p.id === post.id);
  assert.equal(find(await feed(), similar).reason, null); // nothing known yet

  await likes.likePost(learner, liked.id);
  const after = await feed();
  assert.deepEqual(find(after, similar).reason, { topic: "m11rust" });
  assert.equal(find(after, unrelated).reason, null);
  assert.ok(after.indexOf(find(after, similar)) < after.indexOf(find(after, unrelated)));
  assert.ok(after.indexOf(find(after, similar)) < after.indexOf(find(after, liked)), "already liked sinks");

  await likes.unlikePost(learner, liked.id);
  assert.equal(find(await feed(), similar).reason, null);
});

test("an older post on your topic is still found behind hundreds of newer ones", async () => {
  const old = await posts.createPost(other, { content: "a classic on #m11erlang" });
  await prisma.post.update({ where: { id: old.id }, data: { createdAt: new Date("2020-01-01") } });
  const noise = await makeUser("noise");
  await prisma.post.createMany({ data: Array.from({ length: 310 }, () => ({ authorId: noise.id, content: "noise" })) });
  const fan = await makeUser("fan");
  const shown = async (interests) => {
    const page = await listPersonalizedFeed({ ...fan, interests }, { limit: 20 });
    return page.posts.some((p) => p.id === old.id);
  };
  assert.equal(await shown([]), false);
  assert.equal(await shown(["m11erlang"]), true);
  await prisma.user.delete({ where: { id: noise.id } });
});

test("the Following feed has only followed people's posts, newest first", async () => {
  await posts.createPost(followed, { content: "a newer one from someone you follow" });
  const { posts: feed } = await listFollowingFeed(viewer, { limit: 50 });
  assert.ok(feed.length >= 2);
  assert.ok(feed.every((p) => p.author.username === followed.username));
  assert.equal(feed[0].content, "a newer one from someone you follow");

  const first = await listFollowingFeed(viewer, { limit: 1 });
  assert.equal(first.nextOffset, 1);
  const second = await listFollowingFeed(viewer, { offset: 1, limit: 1 });
  assert.notEqual(second.posts[0].id, first.posts[0].id);

  // Following nobody: empty, not everyone's posts.
  assert.deepEqual(await listFollowingFeed(followed), { posts: [], nextOffset: null });
});

test("search finds people by name or @username, and nothing else", async () => {
  await posts.createPost(other, { content: "a very #m11uniquetag discovery about zxqvw" });

  for (const query of [followed.name, `@${followed.username}`, followed.username.toUpperCase()]) {
    const { developers } = await search(viewer, query);
    assert.ok(developers.some((d) => d.username === followed.username), `query: "${query}"`);
  }
  // Post text and tags are not people.
  for (const query of ["zxqvw", "#m11uniquetag"]) {
    assert.deepEqual(await search(viewer, query), { query, developers: [] });
  }
  assert.deepEqual(await search(viewer, "@"), { query: "@", developers: [] });
});

test("a topic lists the posts tagged with it, however it is written", async () => {
  await posts.createPost(other, { content: "tagged #m11signtag" });
  await posts.createPost(other, { content: "mentions m11signtag without tagging it" });
  for (const topic of ["m11signtag", "#m11signtag", "M11SignTag", "M11.Sign Tag"]) {
    const found = await listTopicPosts(viewer, topic);
    assert.deepEqual(found.map((p) => p.content), ["tagged #m11signtag"], `topic: "${topic}"`);
  }
  assert.equal((await listTopicPosts(null, "m11signtag")).length, 1); // signed out too
  assert.deepEqual(await listTopicPosts(viewer, "m11signta"), []); // whole topics only
  assert.deepEqual(await listTopicPosts(viewer, " # "), []);
});

test("popular topics are ordered by posts and leave out unused tags", async () => {
  const topics = await listPopularTopics({ limit: 50 });
  assert.ok(topics.some((t) => t.name === "m11signtag" && t.posts === 1));
  assert.ok(topics.every((t) => t.posts > 0));
  assert.deepEqual(topics.map((t) => t.posts), topics.map((t) => t.posts).sort((a, b) => b - a));
});

test("empty search query returns empty results", async () => {
  const empty = await search(viewer, "   ");
  assert.deepEqual(empty, { query: "", developers: [] });
});
