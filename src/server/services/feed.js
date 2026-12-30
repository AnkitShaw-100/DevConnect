// Feed service: the signed-in home feed (Milestone 11), ranked by the recommender
// in src/lib/recommend.js: by topic (Milestone 23), by what people who liked the
// same posts also liked, and by what was already shown (Milestone 24).
//
// "For you" ranks light rows first and loads the full posts for one page only.
// The order changes as you like and see things, so the next page is not "from
// position 20" but "the best of what isn't on screen yet": the caller passes the
// posts it already shows.
// Logged-out visitors don't use this.
import topicModel from "../../data/topic-model.json" with { type: "json" };
import { prisma } from "../../lib/db.js";
import { postTopics, rankPosts, topicAffinity, topicKey, topicStats } from "../../lib/recommend.js";
import { postInclude } from "./posts.js";
import { serializePost } from "../serialize.js";

const LEARNED = new Map(Object.entries(topicModel.related)); // from ml/, empty until trained

const RECENT_POOL = 300; // newest posts, whatever they are about
const TOPIC_POOL = 200; // plus the newest on the viewer's topics, however old
const ACTIVITY_LIMIT = 100; // newest likes, comments, … that shape their topics
const FEED_LIMIT = 20;

// Bounds on the "similar people" part, so popular posts can't make it slow.
const SEED_POSTS = 30; // newest posts the viewer engaged with
const SEED_PEOPLE = 50; // newest people on each of those, by like and by comment
const PEERS = 60; // people sharing the most of them
const PEER_POSTS = 50; // newest posts each of those liked, and commented on
const PEER_POOL = 100; // posts to consider from all that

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
// counts, whether they follow the author, `signals`: what they did and when,
// `views`/`seenAt`: how often it was shown to them, and `together`/`peers`: the
// people who also engaged with the viewer's posts (see similarity()). Of other
// people only likes and comments count, which are public; saves are private.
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
      UNION ALL
      (SELECT 'open', "postId", "openedAt" AS at FROM "Impression"
        WHERE "userId" = ${userId} AND "openedAt" IS NOT NULL ORDER BY at DESC LIMIT ${ACTIVITY_LIMIT})
    ),
    seed AS (
      SELECT s."postId", p."authorId" FROM signal s JOIN "Post" p ON p.id = s."postId"
      WHERE s.kind IN ('like', 'bookmark', 'comment') AND p."authorId" <> ${userId}
      GROUP BY s."postId", p."authorId" ORDER BY max(s.at) DESC LIMIT ${SEED_POSTS}
    ),
    -- Who else engaged with those. Authors on their own posts say nothing.
    fan AS (
      SELECT seed."postId" AS seed, e.person FROM seed CROSS JOIN LATERAL (
        (SELECT "userId" AS person FROM "Like" l
          WHERE l."postId" = seed."postId" AND "userId" NOT IN (${userId}, seed."authorId")
          ORDER BY "createdAt" DESC LIMIT ${SEED_PEOPLE})
        UNION
        (SELECT "authorId" FROM "Comment" c
          WHERE c."postId" = seed."postId" AND "deletedAt" IS NULL AND "authorId" NOT IN (${userId}, seed."authorId")
          ORDER BY "createdAt" DESC LIMIT ${SEED_PEOPLE})
      ) e
    ),
    peer AS (
      SELECT person FROM fan GROUP BY person ORDER BY count(*) DESC, person LIMIT ${PEERS}
    ),
    peer_post AS (
      SELECT peer.person, e."postId" FROM peer CROSS JOIN LATERAL (
        (SELECT "postId" FROM "Like" l WHERE l."userId" = peer.person
          ORDER BY "createdAt" DESC LIMIT ${PEER_POSTS})
        UNION
        (SELECT "postId" FROM "Comment" c WHERE c."authorId" = peer.person AND "deletedAt" IS NULL
          ORDER BY "createdAt" DESC LIMIT ${PEER_POSTS})
      ) e
      JOIN "Post" p ON p.id = e."postId" AND p."authorId" NOT IN (${userId}, peer.person)
      WHERE e."postId" NOT IN (SELECT "postId" FROM seed)
    ),
    peer_pool AS (
      SELECT "postId", count(*)::int AS peers FROM peer_post
      GROUP BY "postId" ORDER BY peers DESC, "postId" DESC LIMIT ${PEER_POOL}
    ),
    pair AS (
      SELECT pp."postId", fan.seed, count(*)::int AS shared
      FROM peer_post pp JOIN fan ON fan.person = pp.person
      WHERE pp."postId" IN (SELECT "postId" FROM peer_pool)
      GROUP BY pp."postId", fan.seed
    ),
    alike AS (
      SELECT pair."postId", json_agg(json_build_array(pair.shared, f.people)) AS together
      FROM pair JOIN (SELECT seed, count(*)::int AS people FROM fan GROUP BY seed) f ON f.seed = pair.seed
      GROUP BY pair."postId"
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
      UNION
      SELECT "postId" FROM peer_pool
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
        FROM signal WHERE signal."postId" = p.id) AS signals,
      seen.views, extract(epoch FROM seen."lastSeenAt")::float8 * 1000 AS "seenAt",
      coalesce(peer_pool.peers, 0) AS peers, coalesce(alike.together, '[]') AS together
    FROM "Post" p
    LEFT JOIN "Impression" seen ON seen."userId" = ${userId} AND seen."postId" = p.id
    LEFT JOIN peer_pool ON peer_pool."postId" = p.id
    LEFT JOIN alike ON alike."postId" = p.id
    WHERE p.id IN (SELECT id FROM pool UNION SELECT "postId" FROM signal)`;
}

// The "For you" tab, without the posts in `shown` (ids). Posts say why they were
// picked: `reason: { topic }`, `reason: { similar: true }`, or null.
export async function listPersonalizedFeed(user, { shown = [], limit = FEED_LIMIT } = {}) {
  const take = clamp(limit, 1, 50);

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
  for (const row of rows) {
    row.topics = postTopics(row, known);
    row.seen = row.views ? { views: row.views, at: new Date(row.seenAt) } : null;
  }

  const pool = rows.filter((row) => row.candidate);
  const stats = topicStats(pool.map((row) => row.topics));
  const affinity = topicAffinity({
    interests,
    activity: rows.flatMap(({ signals, topics }) =>
      signals.map(({ kind, at }) => ({ kind, at: new Date(at), topics }))
    ),
    stats,
    learned: LEARNED,
  });
  const onScreen = new Set(shown);
  const ranked = rankPosts(pool.filter((row) => !onScreen.has(row.id)), {
    affinity,
    stats,
    engaged: rows.filter(
      ({ authorId, signals }) => authorId !== user.id && signals.some(({ kind }) => kind !== "open")
    ).length,
    followed: new Set(pool.filter((row) => row.followed).map((row) => row.authorId)),
    done: new Set(pool.filter((row) => row.signals.length > 0).map((row) => row.id)),
  });

  const page = ranked.slice(0, take);
  const full = await prisma.post.findMany({
    where: { id: { in: page.map(({ post }) => post.id) } },
    include: postInclude(user.id),
  });
  const byId = new Map(full.map((post) => [post.id, post]));
  return {
    // A post deleted in the meantime is simply left out.
    posts: page.flatMap(({ post, reason, similar }) => {
      const row = byId.get(post.id);
      const topic = names.get(reason);
      return row ? [{ ...serializePost(row), reason: topic ? { topic } : similar ? { similar } : null }] : [];
    }),
    nextOffset: ranked.length > take ? onScreen.size + take : null,
  };
}
