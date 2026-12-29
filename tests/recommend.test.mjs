import { test } from "node:test";
import assert from "node:assert/strict";
import { postTopics, rankPosts, topicAffinity, topicKey, topicMatch, topicStats } from "../src/lib/recommend.js";

const NOW = Date.UTC(2027, 0, 1);
const daysAgo = (days) => new Date(NOW - days * 86_400_000);
const tags = (...slugs) => slugs.map((slug) => ({ slug }));
const about = (...keys) => new Map(keys.map((key) => [key, 1]));
let next = 0;
const post = (topics, extra = {}) => ({
  id: `p${++next}`, authorId: `a${next}`, createdAt: daysAgo(1), likes: 0, comments: 0, topics: about(...topics), ...extra,
});
const rank = (posts, { interests = [], activity = [], ...options } = {}) => {
  const stats = topicStats(posts.map((p) => p.topics));
  return rankPosts(posts, { stats, affinity: topicAffinity({ interests, activity, stats, now: NOW }), now: NOW, ...options });
};
const order = (ranked) => ranked.map((r) => r.post.id);

test("a topic is one topic however it is written", () => {
  for (const text of ["Next.js", "next-js", "nextjs", "NEXT JS"]) assert.equal(topicKey(text), "nextjs");
  assert.notEqual(topicKey("C++"), topicKey("C#"));
});

test("a post's topics come from its hashtags and, at half weight, from its text", () => {
  const known = new Set(["react", "nextjs", "tailwindcss", "go", "docker"]);
  const topics = postTopics({ content: "Moving to Next.js and Tailwind CSS, go team", tags: tags("react") }, known);
  assert.deepEqual([...topics], [["react", 1], ["nextjs", 0.5], ["tailwindcss", 0.5]]); // not "go"
  assert.equal(postTopics({ content: "reactive programming", tags: [] }, known).size, 0); // whole words only
  assert.equal(postTopics({ content: "", tags: [] }).size, 0);
});

test("affinity: interests count most, newer activity more than old, and it stays below 1", () => {
  const like = (key, days) => ({ kind: "like", at: daysAgo(days), topics: about(key) });
  const affinity = topicAffinity({ interests: ["react"], activity: [like("rust", 1), like("java", 200)], now: NOW });
  assert.ok(affinity.get("react") > affinity.get("rust"));
  assert.ok(affinity.get("rust") > affinity.get("java"));
  const keen = topicAffinity({ activity: Array.from({ length: 500 }, () => like("rust", 0)), now: NOW });
  assert.ok(keen.get("rust") < 1);
  assert.equal(topicAffinity({ now: NOW }).size, 0);
});

test("topics often used together pass on some interest, a single pairing doesn't", () => {
  const stats = topicStats([about("react", "nextjs"), about("react", "nextjs"), about("react", "cats")]);
  const affinity = topicAffinity({ interests: ["react"], stats, now: NOW });
  assert.ok(affinity.get("nextjs") > 0 && affinity.get("nextjs") < affinity.get("react"));
  assert.equal(affinity.has("cats"), false);
});

test("a related topic is never given as the reason", () => {
  const pairs = Array.from({ length: 5 }, () => post(["react", "nextjs"]));
  const related = post(["nextjs"]);
  const likes = Array.from({ length: 200 }, () => ({ kind: "like", at: daysAgo(0), topics: about("react") }));
  const ranked = rank([...pairs, related], { interests: ["react"], activity: likes });
  assert.equal(ranked.find((r) => r.post === related).reason, null);
});

test("more matching topics fit better, but never past 1", () => {
  const affinity = new Map([["react", 0.9], ["css", 0.9]]);
  const one = topicMatch(about("react"), affinity);
  const two = topicMatch(about("react", "css"), affinity);
  assert.ok(two.match > one.match && two.match < 1);
  assert.deepEqual(topicMatch(about("cats"), affinity), { match: 0, main: null, best: 0 });
});

test("a post on your topic beats a newer one that isn't, and says why", () => {
  const mine = post(["react"], { createdAt: daysAgo(10) });
  const newer = post(["cooking"], { createdAt: daysAgo(0) });
  const ranked = rank([newer, mine], { interests: ["react"] });
  assert.deepEqual(order(ranked), [mine.id, newer.id]);
  assert.deepEqual(ranked.map((r) => r.reason), ["react", null]);
});

test("learned from activity alone: liking Rust posts brings more Rust", () => {
  const rust = post(["rust"]);
  const other = post(["java"]);
  const activity = [1, 2, 3].map((days) => ({ kind: "like", at: daysAgo(days), topics: about("rust") }));
  assert.deepEqual(order(rank([other, rust], { activity })), [rust.id, other.id]);
});

test("someone new, with no interests or activity, gets the newest and most liked", () => {
  const old = post(["react"], { createdAt: daysAgo(30) });
  const fresh = post(["react"], { createdAt: daysAgo(0) });
  const popular = post(["react"], { createdAt: daysAgo(0), likes: 50 });
  const ranked = rank([old, fresh, popular]);
  assert.deepEqual(order(ranked), [popular.id, fresh.id, old.id]);
  assert.ok(ranked.every((r) => r.reason === null));
});

test("people you follow need no reason, and posts you already dealt with sink", () => {
  const friend = post(["react"]);
  const done = post(["react"]);
  const unseen = post(["react"]);
  const ranked = rank([done, unseen, friend], {
    interests: ["react"], followed: new Set([friend.authorId]), done: new Set([done.id]),
  });
  assert.deepEqual(order(ranked), [friend.id, unseen.id, done.id]);
  assert.equal(ranked[0].reason, null);
});

test("a post you liked doesn't recommend itself over one you haven't seen", () => {
  const liked = post(["rust"]);
  const unseen = post(["java"], { createdAt: daysAgo(3) });
  const activity = ["like", "bookmark", "comment"].map((kind) => ({ kind, at: daysAgo(0), topics: liked.topics }));
  const ranked = rank([liked, unseen], { activity, done: new Set([liked.id]) });
  assert.deepEqual(ranked.map((r) => [r.post.id, r.reason]), [[unseen.id, null], [liked.id, null]]);
});

test("one prolific author doesn't fill the top", () => {
  const loud = Array.from({ length: 6 }, () => post(["react"], { authorId: "loud" }));
  const quiet = post(["react"], { createdAt: daysAgo(3) });
  assert.ok(order(rank([...loud, quiet], { interests: ["react"] })).indexOf(quiet.id) <= 2);
});

test("the order is stable: the same posts in any order rank the same", () => {
  const same = Array.from({ length: 8 }, () => post(["react"], { createdAt: daysAgo(2) }));
  assert.deepEqual(order(rank(same)), order(rank([...same].reverse())));
});
