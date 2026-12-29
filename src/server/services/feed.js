// Feed service: the signed-in home feed (Milestone 11), ranked by the
// content-based recommender since Milestone 23 (src/lib/recommend.js has the
// scoring). Milestone 24 adds signals from what other people engage with.
//
// "For you" ranks light rows first and loads the full posts for one page only.
// Pagination is by OFFSET over that freshly ranked, bounded pool, not a keyset:
// a scored order isn't monotonic in id, and the bounds keep the work cheap.
// Logged-out visitors don't use this.
import { prisma } from "../../lib/db.js";
import { postTopics, rankPosts, topicAffinity, topicKey, topicStats } from "../../lib/recommend.js";
import { postInclude } from "./posts.js";
import { serializePost } from "../serialize.js";

const RECENT_POOL = 300; // newest posts, whatever they are about
const TOPIC_POOL = 200; // plus the newest on the viewer's topics, however old
const ACTIVITY_LIMIT = 100; // newest likes, comments, … that shape their topics
const FEED_LIMIT = 20;

const clamp = (n, lo, hi) => Math.min(Math.max(Number(n) || lo, lo), hi);

// The "Following" tab: posts by people the user follows, newest first, unranked.
export async function listFollowingFeed(user, { offset = 0, limit = FEED_LIMIT } = {}) {
  const take = clamp(limit, 1, 50);
  const start = Math.max(0, Number(offset) || 0);
  const posts = await prisma.post.findMany({
    where: { author: { followers: { some: { followerId: user.id } } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: start,
    take: take + 1, // one extra to detect the next page
    include: postInclude(user.id),
  });
  return {
    posts: posts.slice(0, take).map(serializePost),
    nextOffset: posts.length > take ? start + take : null,
  };
}

// Everything ranking needs, in one round trip: the posts to choose from and the
// ones the viewer already did something with. Each row has the post's tags and
// counts, whether they follow the author, and `signals`: what they did and when.
function rankingRows(userId, interests) {
  return prisma.$queryRaw`
    WITH signal AS (
      (SELECT 'like' AS kind, "postId", "createdAt" AS at FROM "Like"
        WHERE "userId" = ${userId} ORDER BY at DESC LIMIT ${ACTIVITY_LIMIT})
      UNION ALL
      (SELECT 'bookmark', "postId", "createdAt" AS at FROM "Bookmark"
        WHERE "userId" = ${userId} ORDER BY at DESC LIMIT ${ACTIVITY_LIMIT})
      UNION ALL
      -- Ten comments under one post are one sign of interest, dated by the newest.
      (SELECT 'comment', "postId", max("createdAt") AS at FROM "Comment"
        WHERE "authorId" = ${userId} AND "deletedAt" IS NULL
        GROUP BY "postId" ORDER BY at DESC LIMIT ${ACTIVITY_LIMIT})
      UNION ALL
      (SELECT 'post', id, "createdAt" AS at FROM "Post"
        WHERE "authorId" = ${userId} ORDER BY at DESC LIMIT ${ACTIVITY_LIMIT})
    ),
    topic AS (
      SELECT id FROM "Tag" WHERE slug = ANY(${interests})
      UNION
      SELECT pt."B" FROM "_PostTags" pt JOIN signal ON signal."postId" = pt."A"
    ),
    pool AS (
      (SELECT id FROM "Post" WHERE "authorId" <> ${userId}
        ORDER BY "createdAt" DESC LIMIT ${RECENT_POOL})
      UNION
      (SELECT id FROM "Post" p WHERE "authorId" <> ${userId}
        AND EXISTS (SELECT 1 FROM "_PostTags" pt JOIN topic ON topic.id = pt."B" WHERE pt."A" = p.id)
        ORDER BY "createdAt" DESC LIMIT ${TOPIC_POOL})
    )
    SELECT p.id, p."authorId", p."createdAt", p.content,
      p.id IN (SELECT id FROM pool) AS candidate,
      EXISTS (SELECT 1 FROM "Follow" f
        WHERE f."followerId" = ${userId} AND f."followingId" = p."authorId") AS followed,
      (SELECT count(*)::int FROM "Like" l WHERE l."postId" = p.id) AS likes,
      (SELECT count(*)::int FROM "Comment" c WHERE c."postId" = p.id AND c."deletedAt" IS NULL) AS comments,
      (SELECT coalesce(json_agg(json_build_object('slug', t.slug, 'label', t.label)), '[]')
        FROM "_PostTags" pt JOIN "Tag" t ON t.id = pt."B" WHERE pt."A" = p.id) AS tags,
      (SELECT coalesce(json_agg(json_build_object('kind', kind, 'at', extract(epoch FROM at) * 1000)), '[]')
        FROM signal WHERE signal."postId" = p.id) AS signals
    FROM "Post" p
    WHERE p.id IN (SELECT id FROM pool UNION SELECT "postId" FROM signal)`;
}

// The "For you" tab. Posts picked for a topic carry `reason: { topic }`.
export async function listPersonalizedFeed(user, { offset = 0, limit = FEED_LIMIT } = {}) {
  const take = clamp(limit, 1, 50);
  const start = Math.max(0, Number(offset) || 0);

  const interests = user.interests ?? [];
  const rows = await rankingRows(user.id, interests);

  // Every topic in play, by key, with the name to show for it: the longest
  // spelling, so "Next.js" rather than "nextjs".
  const names = new Map();
  for (const { slug, label } of rows.flatMap((row) => row.tags)) {
    const key = topicKey(slug);
    if (label.length > (names.get(key) ?? "").length) names.set(key, label);
  }
  const known = new Set([...names.keys(), ...interests.map(topicKey)]);
  for (const row of rows) row.topics = postTopics(row, known);

  const pool = rows.filter((row) => row.candidate);
  const stats = topicStats(pool.map((row) => row.topics));
  const affinity = topicAffinity({
    interests,
    activity: rows.flatMap(({ signals, topics }) =>
      signals.map(({ kind, at }) => ({ kind, at: new Date(at), topics }))
    ),
    stats,
  });
  const ranked = rankPosts(pool, {
    affinity,
    stats,
    followed: new Set(pool.filter((row) => row.followed).map((row) => row.authorId)),
    done: new Set(pool.filter((row) => row.signals.length > 0).map((row) => row.id)),
  });

  const page = ranked.slice(start, start + take);
  const full = await prisma.post.findMany({
    where: { id: { in: page.map(({ post }) => post.id) } },
    include: postInclude(user.id),
  });
  const byId = new Map(full.map((post) => [post.id, post]));
  return {
    // A post deleted in the meantime is simply left out.
    posts: page.flatMap(({ post, reason }) => {
      const row = byId.get(post.id);
      const topic = names.get(reason);
      return row ? [{ ...serializePost(row), reason: topic ? { topic } : null }] : [];
    }),
    nextOffset: start + take < ranked.length ? start + take : null,
  };
}
