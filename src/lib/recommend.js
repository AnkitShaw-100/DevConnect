// The recommender. Content-based (Milestone 23): what someone cares about, as a
// weight per topic, matched against what a post is about. Collaborative
// (Milestone 24): what people who liked the same posts also liked. Pure
// functions, no database; server/services/feed.js feeds them.
//
//   affinity(topic) = from picked interests and from what they like, comment on,
//                     save and write, newer activity counting more; 0..1
//   taste(post)     = topic match, joined by similarity to posts they liked
//   score(post)     = taste + follows + recency + popularity - already dealt with
//                     - shown before, then spread over authors and topics

const DAY = 86_400_000;

// How strongly each thing says "I care about this topic".
export const SIGNALS = { interest: 3, bookmark: 1.5, comment: 1.25, post: 1.25, like: 1, open: 0.5 };
const HALF_LIFE_DAYS = 45; // activity counts half after this long; interests don't fade
const SATURATION = 1.5; // weight at which affinity reaches one half
const RELATED_SHARE = 0.3; // how much of an affinity a related topic inherits
const MIN_TOGETHER = 2; // posts two topics must share to count as related
const TEXT_MATCH = 0.5; // a topic named in the text counts half a hashtag
const COMMON_TOPIC_CUT = 0.4; // a topic on every post is worth this much less

const W_TASTE = 5;
const W_FOLLOW = 3;
const W_RECENCY = 2;
const W_POPULARITY = 0.3;
const W_DONE = 1; // off for one already liked, saved, commented on or opened
const W_SEEN = 3; // most that comes off for one shown again and again
const SEEN_HALF = 2; // views at which half of that comes off
const SEEN_HALF_LIFE_DAYS = 3; // and half of it is forgiven after this long
const AUTHOR_REPEAT = 0.8; // off for each better post by the same author
const TOPIC_REPEAT = 0.15; // and on the same main topic, up to a limit
const TOPIC_REPEAT_MAX = 6;

// Match needed before we say "because you like …". Not below RELATED_SHARE: a
// merely related topic isn't one they like.
const REASON_MIN = 0.3;

const TOGETHER_HALF = 2; // people two posts must share to be believed halfway
const COLLAB_TRUST = 5; // posts to engage with before similarity counts half
const SIMILAR_MIN = 0.1; // similarity needed to give it as the reason
const SIMILAR_PEOPLE = 2; // and people behind it: one would give away who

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
// `learned`: Map(topic key -> { other key: 0..1 }), how closely topics go together
// according to the trained model (Milestone 25, see ml/README.md).
export function topicAffinity({ interests = [], activity = [], stats, learned = new Map(), now = Date.now() }) {
  const weight = new Map();
  const add = (key, amount) => weight.set(key, (weight.get(key) ?? 0) + amount);
  for (const slug of new Set(interests.map(topicKey))) add(slug, SIGNALS.interest);
  for (const { kind, at, topics } of activity) {
    const fade = 0.5 ** (Math.max(now - at.getTime(), 0) / DAY / HALF_LIFE_DAYS);
    for (const [key, share] of topics) add(key, SIGNALS[kind] * fade * share);
  }
  const affinity = new Map([...weight].map(([key, w]) => [key, w / (w + SATURATION)]));

  // Topics often seen beside these, here or in the trained model, get part of it,
  // never more than they had.
  const related = new Map();
  const pass = (key, amount) => amount > (related.get(key) ?? 0) && related.set(key, amount);
  for (const [key, value] of affinity) {
    for (const [other, shared] of stats?.together.get(key) ?? []) {
      if (shared < MIN_TOGETHER) continue;
      pass(other, value * RELATED_SHARE * (shared / stats.count.get(key)));
    }
    for (const [other, closeness] of Object.entries(learned.get(key) ?? {})) {
      pass(other, value * RELATED_SHARE * closeness);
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

// How alike a post is to the ones the viewer engaged with: 0..1. `together` has
// one [shared, seedPeople] per such post: how many people engaged with both, and
// with that one. Cosine similarity, so posts everyone likes say little, and held
// back while few people are behind it.
export function similarity(together, postPeople) {
  let gap = 1;
  for (const [shared, seedPeople] of together) {
    const cosine = shared / Math.sqrt(Math.max(seedPeople, shared) * Math.max(postPeople, shared));
    gap *= 1 - (cosine * shared) / (shared + TOGETHER_HALF);
  }
  return 1 - gap;
}

// What to take off for having shown a post before: more each time, fading.
export function seenPenalty(seen, now = Date.now()) {
  if (!seen) return 0;
  const days = Math.max(now - seen.at.getTime(), 0) / DAY;
  return W_SEEN * (seen.views / (seen.views + SEEN_HALF)) * 0.5 ** (days / SEEN_HALF_LIFE_DAYS);
}

// Best first. Each post: { id, authorId, createdAt, topics, likes, comments },
// optionally `seen` ({ views, at }), and `together` with `peers`, the number of
// people behind it. `engaged`: how many posts the viewer liked, saved or commented
// on. Returns { post, reason, similar }: `reason` is the topic key it was picked
// for, `similar` is true if it was picked for what similar people like, and
// neither is set when it is there because you follow the author.
export function rankPosts(
  posts,
  { affinity, stats, engaged = 0, followed = new Set(), done = new Set(), now = Date.now() }
) {
  const trust = engaged / (engaged + COLLAB_TRUST);
  const newestFirst = (a, b) => b.post.createdAt - a.post.createdAt || (a.post.id < b.post.id ? 1 : -1);
  const scored = posts.map((post) => {
    // A post they already dealt with gets no taste points: liking it is part of
    // why they like the topic, so it would keep recommending itself.
    const dealtWith = done.has(post.id);
    const { match, main, best } = topicMatch(dealtWith ? new Map() : post.topics, affinity, stats);
    const alike = dealtWith || !post.together?.length ? 0 : trust * similarity(post.together, Math.max(post.likes, post.peers));
    const taste = 1 - (1 - match) * (1 - alike);
    const ageDays = Math.max(now - post.createdAt.getTime(), 0) / DAY;
    const follows = followed.has(post.authorId);
    const score =
      taste * W_TASTE +
      (follows ? W_FOLLOW : 0) +
      W_RECENCY / (1 + ageDays) +
      Math.log1p(post.likes + 2 * post.comments) * W_POPULARITY -
      (dealtWith ? W_DONE : 0) -
      seenPenalty(post.seen, now);
    const reason = !follows && best >= REASON_MIN ? main : null;
    const similar = !follows && !reason && alike >= SIMILAR_MIN && post.peers >= SIMILAR_PEOPLE;
    return { post, score, main, reason, similar };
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
  return scored.map(({ post, reason, similar }) => ({ post, reason, similar }));
}
