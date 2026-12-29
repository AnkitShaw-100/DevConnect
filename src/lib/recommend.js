// The content-based recommender (Milestone 23): what someone cares about, as a
// weight per topic, matched against what a post is about. Pure functions, no
// database; server/services/feed.js feeds them.
//
//   affinity(topic) = from picked interests and from what they like, comment on,
//                     save and write, newer activity counting more; 0..1
//   score(post)     = topic match + follows + recency + popularity
//                     - already dealt with, then spread over authors and topics

const DAY = 86_400_000;

// How strongly each thing says "I care about this topic".
export const SIGNALS = { interest: 3, bookmark: 1.5, comment: 1.25, post: 1.25, like: 1 };
const HALF_LIFE_DAYS = 45; // activity counts half after this long; interests don't fade
const SATURATION = 1.5; // weight at which affinity reaches one half
const RELATED_SHARE = 0.3; // how much of an affinity a related topic inherits
const MIN_TOGETHER = 2; // posts two topics must share to count as related
const TEXT_MATCH = 0.5; // a topic named in the text counts half a hashtag
const COMMON_TOPIC_CUT = 0.4; // a topic on every post is worth this much less

const W_TOPIC = 5;
const W_FOLLOW = 3;
const W_RECENCY = 2;
const W_POPULARITY = 0.3;
const W_DONE = 1; // off for one already liked, saved or commented on
const AUTHOR_REPEAT = 0.8; // off for each better post by the same author
const TOPIC_REPEAT = 0.15; // and on the same main topic, up to a limit
const TOPIC_REPEAT_MAX = 6;

// Match needed before we say "because you like …". Not below RELATED_SHARE: a
// merely related topic isn't one they like.
const REASON_MIN = 0.3;

// One key per topic however it is written: "Next.js", "next-js", "#nextjs".
export const topicKey = (text) => text.toLowerCase().replace(/[\s._-]+/g, "");

// What a post is about: Map(topic key -> 0..1). Hashtags count fully. Known
// topics (`known`: Set of keys) written out in the text count half; very short
// names ("Go", "C") are too often ordinary words, so those need the hashtag.
export function postTopics({ content = "", tags = [] }, known = new Set()) {
  const topics = new Map(tags.map((tag) => [topicKey(tag.slug), 1]));
  const words = content.toLowerCase().match(/[\p{L}\p{N}+#]+(?:[.-][\p{L}\p{N}]+)*/gu) ?? [];
  words.forEach((word, index) => {
    const pair = index + 1 < words.length ? topicKey(word + words[index + 1]) : "";
    for (const key of [topicKey(word), pair]) {
      if (key.length >= 3 && known.has(key) && !topics.has(key)) topics.set(key, TEXT_MATCH);
    }
  });
  return topics;
}

// The topics on these posts: how many posts each is on, and how many share it
// with each other topic.
export function topicStats(topicMaps) {
  const count = new Map();
  const together = new Map(); // key -> Map(other key -> posts with both)
  for (const topics of topicMaps) {
    for (const a of topics.keys()) {
      count.set(a, (count.get(a) ?? 0) + 1);
      for (const b of topics.keys()) {
        if (a === b) continue;
        if (!together.has(a)) together.set(a, new Map());
        together.get(a).set(b, (together.get(a).get(b) ?? 0) + 1);
      }
    }
  }
  return { posts: topicMaps.length, count, together };
}

// The viewer's topic vector: Map(topic key -> 0..1). `activity` is a list of
// { kind, at: Date, topics: Map } with a kind from SIGNALS.
export function topicAffinity({ interests = [], activity = [], stats, now = Date.now() }) {
  const weight = new Map();
  const add = (key, amount) => weight.set(key, (weight.get(key) ?? 0) + amount);
  for (const slug of new Set(interests.map(topicKey))) add(slug, SIGNALS.interest);
  for (const { kind, at, topics } of activity) {
    const fade = 0.5 ** (Math.max(now - at.getTime(), 0) / DAY / HALF_LIFE_DAYS);
    for (const [key, share] of topics) add(key, SIGNALS[kind] * fade * share);
  }
  const affinity = new Map([...weight].map(([key, w]) => [key, w / (w + SATURATION)]));

  // Topics often seen beside these get part of it, never more than they had.
  const related = new Map();
  for (const [key, value] of affinity) {
    for (const [other, shared] of stats?.together.get(key) ?? []) {
      if (shared < MIN_TOGETHER) continue;
      const passed = value * RELATED_SHARE * (shared / stats.count.get(key));
      if (passed > (related.get(other) ?? 0)) related.set(other, passed);
    }
  }
  for (const [key, value] of related) affinity.set(key, Math.max(affinity.get(key) ?? 0, value));
  return affinity;
}

// How well a post fits: 0..1, plus the topic that says most. Each matching topic
// closes part of the remaining gap to 1, so more matches help but never run away.
export function topicMatch(topics, affinity, stats) {
  let gap = 1;
  let main = null;
  let best = 0;
  for (const [key, share] of topics) {
    const common = stats?.posts ? (stats.count.get(key) ?? 0) / stats.posts : 0;
    const part = (affinity.get(key) ?? 0) * share * (1 - COMMON_TOPIC_CUT * common);
    gap *= 1 - part;
    if (part > best) [best, main] = [part, key];
  }
  return { match: 1 - gap, main, best };
}

// Best first. Each post: { id, authorId, createdAt, topics, likes, comments }.
// Returns { post, reason }, where `reason` is the topic key it was picked for, or
// null (also when it is there because you follow the author).
export function rankPosts(posts, { affinity, stats, followed = new Set(), done = new Set(), now = Date.now() }) {
  const newestFirst = (a, b) => b.post.createdAt - a.post.createdAt || (a.post.id < b.post.id ? 1 : -1);
  const scored = posts.map((post) => {
    // A post they already dealt with gets no topic points: liking it is part of
    // why they like the topic, so it would keep recommending itself.
    const dealtWith = done.has(post.id);
    const { match, main, best } = topicMatch(dealtWith ? new Map() : post.topics, affinity, stats);
    const ageDays = Math.max(now - post.createdAt.getTime(), 0) / DAY;
    const follows = followed.has(post.authorId);
    const score =
      match * W_TOPIC +
      (follows ? W_FOLLOW : 0) +
      W_RECENCY / (1 + ageDays) +
      Math.log1p(post.likes + 2 * post.comments) * W_POPULARITY -
      (dealtWith ? W_DONE : 0);
    return { post, score, main, reason: !follows && best >= REASON_MIN ? main : null };
  });
  scored.sort((a, b) => b.score - a.score || newestFirst(a, b));

  // Push repeats down so one author or topic can't fill the top of the feed.
  const authors = new Map();
  const mains = new Map();
  for (const item of scored) {
    const byAuthor = authors.get(item.post.authorId) ?? 0;
    const onTopic = item.main ? (mains.get(item.main) ?? 0) : 0;
    item.score -= byAuthor * AUTHOR_REPEAT + Math.min(onTopic, TOPIC_REPEAT_MAX) * TOPIC_REPEAT;
    authors.set(item.post.authorId, byAuthor + 1);
    if (item.main) mains.set(item.main, onTopic + 1);
  }
  scored.sort((a, b) => b.score - a.score || newestFirst(a, b));
  return scored.map(({ post, reason }) => ({ post, reason }));
}
