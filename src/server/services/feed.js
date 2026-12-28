// Feed service (Milestone 11): the personalized, signed-in home feed.
//
// This is a transparent HEURISTIC blend — follows + interest-tag overlap +
// recency + light popularity, with a per-author diversity nudge. The learned
// recommender (topic vectors + collaborative, Phase 5 / M17-19) augments or
// replaces this scoring; the serving shape (read + blend at request time) is
// already what the roadmap describes.
//
// Pagination is by OFFSET over a bounded, freshly-ranked candidate window, not
// a keyset: a scored order isn't monotonic in id, and the window keeps the work
// cheap. Logged-out users don't use this (their home stays reverse-chronological
// dummy data in M11); only signed-in users get the personalized feed.
import { prisma } from "../../lib/db.js";
import { postInclude } from "./posts.js";
import { serializePost } from "../serialize.js";

const CANDIDATE_WINDOW = 300; // most-recent posts considered per request
const FEED_LIMIT = 20;

const clamp = (n, lo, hi) => Math.min(Math.max(Number(n) || lo, lo), hi);

// Weights — deliberately simple and readable; tuned by the learned model later.
const W_FOLLOW = 3;
const W_INTEREST = 1.5; // per matching tag, capped
const W_RECENCY = 2;
const W_POPULARITY = 0.3;
const DIVERSITY_PENALTY = 0.8; // subtracted per earlier post from the same author

function scorePost(post, { followed, interests, now }) {
  let score = 0;
  if (followed.has(post.authorId)) score += W_FOLLOW;

  const overlap = post.tags.reduce((n, tag) => (interests.has(tag.slug) ? n + 1 : n), 0);
  score += Math.min(overlap, 3) * W_INTEREST;

  const ageHours = (now - post.createdAt.getTime()) / 3_600_000;
  score += (1 / (1 + Math.max(ageHours, 0) / 24)) * W_RECENCY; // ~halves each day

  score += Math.log1p(post._count?.likes ?? 0) * W_POPULARITY;
  return score;
}

// Rank the candidates: score, sort, then a diversity pass that pushes a
// author's 2nd/3rd/... post down so one prolific author can't own the top.
function rank(candidates, ctx) {
  const scored = candidates.map((post) => ({ post, base: scorePost(post, ctx) }));
  scored.sort((a, b) => b.base - a.base || b.post.createdAt - a.post.createdAt);

  const seen = Object.create(null);
  for (const s of scored) {
    const n = seen[s.post.authorId] ?? 0;
    s.adj = s.base - DIVERSITY_PENALTY * n;
    seen[s.post.authorId] = n + 1;
  }
  scored.sort((a, b) => b.adj - a.adj || b.post.createdAt - a.post.createdAt);
  return scored;
}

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

export async function listPersonalizedFeed(user, { offset = 0, limit = FEED_LIMIT } = {}) {
  const take = clamp(limit, 1, 50);
  const start = Math.max(0, Number(offset) || 0);

  const [following, candidates] = await Promise.all([
    prisma.follow.findMany({ where: { followerId: user.id }, select: { followingId: true } }),
    prisma.post.findMany({
      where: { authorId: { not: user.id } }, // don't show the user their own posts
      orderBy: { createdAt: "desc" },
      take: CANDIDATE_WINDOW,
      include: postInclude(user.id),
    }),
  ]);

  const ctx = {
    followed: new Set(following.map((f) => f.followingId)),
    interests: new Set(user.interests ?? []),
    now: Date.now(),
  };

  const ranked = rank(candidates, ctx);
  const page = ranked.slice(start, start + take);
  const nextOffset = start + take < ranked.length ? start + take : null;
  return { posts: page.map((r) => serializePost(r.post)), nextOffset };
}
