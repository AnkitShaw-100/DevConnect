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
import * as comments from "../src/server/services/comments.js";
import * as bookmarks from "../src/server/services/bookmarks.js";
import { recordImpressions } from "../src/server/services/impressions.js";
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

test("personalized feed pages leave out what is already shown", async () => {
  const freshViewer = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id } });
  const first = await listPersonalizedFeed(freshViewer, { limit: 2 });
  assert.equal(first.posts.length, 2);
  assert.equal(first.nextOffset, 2);

  // Seeing the first page changes the ranking; the second still doesn't repeat it.
  const shown = first.posts.map((p) => p.id);
  await recordImpressions(viewer, { seen: shown });
  const second = await listPersonalizedFeed(freshViewer, { shown, limit: 2 });
  assert.equal(second.posts.length, 2);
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

const impression = (user, post) =>
  prisma.impression.findUnique({ where: { userId_postId: { userId: user.id, postId: post.id } } });
const ageImpression = (user, post, ms) =>
  prisma.impression.update({
    where: { userId_postId: { userId: user.id, postId: post.id } },
    data: { lastSeenAt: new Date(Date.now() - ms) },
  });

test("impressions: one row per post, a view per visit, never your own or a missing post", async () => {
  const reader = await makeUser("reader");
  const [post, old] = [
    await posts.createPost(other, { content: "to be seen" }),
    await posts.createPost(other, { content: "seen long ago" }),
  ];
  const own = await posts.createPost(reader, { content: "mine" });

  await recordImpressions(reader, { seen: [post.id, post.id, old.id, own.id, "no-such-post"] });
  assert.equal(await prisma.impression.count({ where: { userId: reader.id } }), 2);
  const first = await impression(reader, post);
  assert.deepEqual([first.views, first.openedAt], [1, null]);
  assert.ok(Math.abs(Date.now() - first.lastSeenAt) < 60_000, "stored in UTC");

  await recordImpressions(reader, { seen: [post.id] }); // still the same visit
  assert.equal((await impression(reader, post)).views, 1);
  await ageImpression(reader, post, 3_600_000);
  await ageImpression(reader, old, 91 * 86_400_000);
  await recordImpressions(reader, { opened: post.id });
  const again = await impression(reader, post);
  assert.equal(again.views, 2);
  assert.ok(again.openedAt);
  assert.equal(await impression(reader, old), null, "rows past their time are removed");

  await recordImpressions(reader, { seen: [post.id] }); // seeing it doesn't undo opening it
  assert.ok((await impression(reader, post)).openedAt);
  await recordImpressions(reader, {}); // nothing to do
  await Promise.all([[post.id, old.id], [old.id, post.id]].map((seen) => recordImpressions(reader, { seen })));

  await posts.deletePost(other, post.id);
  assert.equal(await impression(reader, post), null, "goes with the post");
});

test("the feed moves on from posts already shown, and opening one teaches it the topic", async () => {
  const reader = await makeUser("mover");
  const [newer, older, sameTopic] = [
    await posts.createPost(await makeUser("w1"), { content: "newer #m11go1" }),
    await posts.createPost(await makeUser("w2"), { content: "older #m11go2" }),
    await posts.createPost(await makeUser("w3"), { content: "also #m11go1" }),
  ];
  await prisma.post.update({ where: { id: older.id }, data: { createdAt: new Date(Date.now() - 3_600_000) } });
  const ids = async () => (await listPersonalizedFeed(reader, { limit: 50 })).posts.map((p) => p.id);
  const above = (list, a, b) => list.indexOf(a.id) < list.indexOf(b.id);

  assert.ok(above(await ids(), newer, older));
  await recordImpressions(reader, { seen: [newer.id] });
  assert.ok(above(await ids(), older, newer));

  await prisma.post.update({ where: { id: sameTopic.id }, data: { createdAt: new Date(Date.now() - 7_200_000) } });
  assert.ok(above(await ids(), older, sameTopic));
  await recordImpressions(reader, { opened: newer.id });
  assert.ok(above(await ids(), sameTopic, older));
});

test("posts liked by people who like what you like come up, from two people on", async () => {
  const me = await makeUser("me");
  const fans = [await makeUser("fan1"), await makeUser("fan2")];
  const writer = await makeUser("writer");
  const seeds = [
    await posts.createPost(writer, { content: "seed one" }),
    await posts.createPost(writer, { content: "seed two" }),
  ];
  const [target, saved] = [
    await posts.createPost(await makeUser("w4"), { content: "found through others" }),
    await posts.createPost(await makeUser("w5"), { content: "saved in private" }),
  ];
  // Old enough to be outside the newest posts: only the fans can bring it up.
  await prisma.post.updateMany({ where: { id: { in: [target.id, saved.id] } }, data: { createdAt: new Date("2020-01-01") } });
  const noise = await makeUser("noise2");
  await prisma.post.createMany({ data: Array.from({ length: 310 }, () => ({ authorId: noise.id, content: "noise" })) });
  const found = async (post) => (await listPersonalizedFeed(me, { limit: 50 })).posts.find((p) => p.id === post.id);

  for (const seed of seeds) {
    await likes.likePost(me, seed.id);
    await likes.likePost(writer, seed.id); // authors liking their own posts don't count
    for (const fan of fans) await likes.likePost(fan, seed.id);
  }
  for (const fan of fans) await bookmarks.bookmarkPost(fan, saved.id);
  assert.equal(await found(target), undefined);

  await likes.likePost(fans[0], target.id);
  assert.equal((await found(target)).reason, null, "one person is not named as the reason");
  await comments.addComment(fans[1], target.id, { content: "agreed" });
  assert.deepEqual((await found(target)).reason, { similar: true });
  assert.equal(await found(saved), undefined, "what others save stays private");

  for (const seed of seeds) await likes.unlikePost(me, seed.id);
  assert.equal(await found(target), undefined);
  await prisma.user.delete({ where: { id: noise.id } });
});
