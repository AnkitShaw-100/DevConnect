import { test } from "node:test";
import assert from "node:assert/strict";
import model from "../src/data/topic-model.json" with { type: "json" };
import { postTopics, rankPosts, seenPenalty, similarity, topicAffinity, topicKey, topicMatch, topicStats } from "../src/lib/recommend.js";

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

// --- Milestone 24: similar people, and posts already shown ---

test("similarity: more shared people count more, and a post everyone likes counts little", () => {
  assert.equal(similarity([], 10), 0);
  const [one, five] = [similarity([[1, 5]], 5), similarity([[5, 5]], 5)];
  assert.ok(five > one && one > 0 && five < 1);
  assert.ok(similarity([[5, 5]], 1000) < five / 5);
  assert.ok(similarity([[5, 5], [5, 5]], 5) > five); // like two of your posts
  assert.ok(similarity([[3, 1]], 0) <= 1); // counts that don't add up
});

test("what similar people like comes up without any shared topic, and says so", () => {
  const alike = post(["cooking"], { together: [[4, 5], [4, 5]], peers: 4, likes: 4 });
  const plain = post(["java"], { likes: 4 });
  const ranked = rank([plain, alike], { engaged: 10 });
  assert.deepEqual(ranked.map((r) => [r.post.id, r.reason, r.similar]), [[alike.id, null, true], [plain.id, null, false]]);
});

test("one person behind it is never given as the reason", () => {
  const alike = post([], { together: [[1, 1], [1, 1], [1, 1], [1, 1]], peers: 1 });
  assert.equal(rank([alike], { engaged: 100 })[0].similar, false);
});

test("similar people weigh more the more the viewer has engaged with", () => {
  const make = () => [
    post(["cooking"], { together: [[5, 5]], peers: 5, likes: 5, createdAt: daysAgo(6) }),
    post(["java"], { likes: 5, createdAt: daysAgo(1) }),
  ];
  const first = (engaged) => {
    const posts = make();
    return posts.indexOf(rank(posts, { engaged })[0].post);
  };
  assert.equal(first(0), 1);
  assert.equal(first(50), 0);
});

test("the topic is the reason when both apply, and following needs none", () => {
  const both = { together: [[5, 5]], peers: 5, likes: 5 };
  const [mine, friend] = [post(["react"], both), post(["react"], both)];
  const ranked = rank([mine, friend], { interests: ["react"], engaged: 50, followed: new Set([friend.authorId]) });
  const of = (p) => ranked.find((r) => r.post === p);
  assert.deepEqual([of(mine).reason, of(mine).similar], ["react", false]);
  assert.deepEqual([of(friend).reason, of(friend).similar], [null, false]);
});

test("a post shown before drops, more each time, and comes back after a while", () => {
  const seen = (views, days) => seenPenalty({ views, at: daysAgo(days) }, NOW);
  assert.equal(seenPenalty(null), 0);
  assert.ok(seen(5, 0) > seen(1, 0));
  assert.ok(seen(1000, 0) <= 3);
  assert.ok(seen(5, 7) < seen(5, 0) / 4);

  const [shown, fresh] = [post(["react"]), post(["react"], { createdAt: daysAgo(2) })];
  assert.deepEqual(order(rank([shown, fresh])), [shown.id, fresh.id]);
  shown.seen = { views: 1, at: daysAgo(0) };
  assert.deepEqual(order(rank([shown, fresh])), [fresh.id, shown.id]);
  shown.seen.at = daysAgo(14);
  assert.deepEqual(order(rank([shown, fresh])), [shown.id, fresh.id]);
});

// --- Milestone 25: topics the trained model says go together ---

test("the trained model passes on interest without any posts to learn from", () => {
  const learned = new Map([["react", { nextjs: 0.8, css: 0.2 }]]);
  const affinity = topicAffinity({ interests: ["react"], learned, now: NOW });
  assert.ok(affinity.get("react") > affinity.get("nextjs"));
  assert.ok(affinity.get("nextjs") > affinity.get("css") && affinity.get("css") > 0);

  // A topic they picked themselves is not lowered by it.
  const both = topicAffinity({ interests: ["react", "nextjs"], learned, now: NOW });
  assert.equal(both.get("nextjs"), both.get("react"));
});

test("someone new who picked React sees Next.js before other posts, without a false reason", () => {
  const [related, other] = [post(["nextjs"], { createdAt: daysAgo(4) }), post(["cooking"], { createdAt: daysAgo(3) })];
  const affinity = topicAffinity({ interests: ["react"], learned: new Map([["react", { nextjs: 1 }]]), now: NOW });
  assert.deepEqual(order(rankPosts([other, related], { affinity, now: NOW })), [related.id, other.id]);
  assert.ok(rankPosts([related], { affinity, now: NOW }).every((r) => r.reason === null));
});

test("the trained model's file can be used: known spelling, closeness between 0 and 1", () => {
  for (const [topic, others] of Object.entries(model.related)) {
    assert.equal(topic, topicKey(topic));
    for (const [other, closeness] of Object.entries(others)) {
      assert.equal(other, topicKey(other));
      assert.notEqual(other, topic);
      assert.ok(closeness > 0 && closeness <= 1, `${topic} -> ${other}: ${closeness}`);
    }
  }
  if (Object.keys(model.related).length > 0) assert.ok(model.trained.metrics, "says how it was measured");
});
