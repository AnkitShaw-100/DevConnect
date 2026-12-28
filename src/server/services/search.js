// People search (Milestone 11) — the navbar's search box. Matches name or
// username, case-insensitively. Topics are browsed instead, from Explore and
// Trending (see topics.js). Viewer is optional: search is a public read, so
// logged-out visitors can search too (they just follow nobody).
import { prisma } from "../../lib/db.js";
import { searchTerm } from "../../lib/validation.js";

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
  if (!q) return { query: "", developers: [] };
  const term = searchTerm(q); // without a leading @
  if (!term) return { query: q, developers: [] };

  const developers = await prisma.user.findMany({
    where: {
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { username: { contains: term, mode: "insensitive" } },
      ],
    },
    orderBy: { username: "asc" },
    take: clamp(limit, 1, 50),
    select: { id: true, username: true, name: true, role: true, avatarColor: true, image: true, bio: true, skills: true },
  });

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
    developers: developers.map((d) => serializeDeveloper(d, { followedByViewer: followed.has(d.id) })),
  };
}
