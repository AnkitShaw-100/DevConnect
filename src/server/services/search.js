// Search service (Milestone 11): find posts and developers.
//
// Posts match on content or on a tag (label/slug); developers match on name,
// username or an exact skill. Case-insensitive. Viewer is optional — search is
// a public read, so logged-out visitors can search too (viewer flags are just
// false for them). Results are serialized to the same shapes the feed/profile
// use.
import { prisma } from "../../lib/db.js";
import { searchTerm } from "../../lib/validation.js";
import { postInclude } from "./posts.js";
import { serializePost } from "../serialize.js";

const clamp = (n, lo, hi) => Math.min(Math.max(Number(n) || lo, lo), hi);

export function serializeDeveloper(user, { followedByViewer = false } = {}) {
  return {
    username: user.username,
    name: user.name,
    role: user.role,
    avatarColor: user.avatarColor,
    image: user.image ?? null,
    bio: user.bio,
    skills: user.skills,
    followedByViewer,
  };
}

export async function search(viewer, query, { limit = 20 } = {}) {
  const q = String(query ?? "").trim();
  if (!q) return { query: "", posts: [], developers: [] };
  const take = clamp(limit, 1, 50);
  const term = searchTerm(q); // without a leading @ or #
  if (!term) return { query: q, posts: [], developers: [] };
  const lower = term.toLowerCase();

  const [posts, developers] = await Promise.all([
    prisma.post.findMany({
      where: {
        OR: [
          { content: { contains: q, mode: "insensitive" } },
          { tags: { some: { label: { contains: term, mode: "insensitive" } } } },
          { tags: { some: { slug: { contains: lower } } } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take,
      include: postInclude(viewer?.id ?? null),
    }),
    prisma.user.findMany({
      where: {
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { username: { contains: lower } },
          { skills: { has: term } },
        ],
      },
      orderBy: { username: "asc" },
      take,
      select: { id: true, username: true, name: true, role: true, avatarColor: true, image: true, bio: true, skills: true },
    }),
  ]);

  // Annotate each developer with whether the (signed-in) viewer follows them,
  // so the card's follow button starts in the right state.
  let followed = new Set();
  if (viewer?.id && developers.length) {
    const edges = await prisma.follow.findMany({
      where: { followerId: viewer.id, followingId: { in: developers.map((d) => d.id) } },
      select: { followingId: true },
    });
    followed = new Set(edges.map((e) => e.followingId));
  }

  return {
    query: q,
    posts: posts.map(serializePost),
    developers: developers.map((d) => serializeDeveloper(d, { followedByViewer: followed.has(d.id) })),
  };
}
