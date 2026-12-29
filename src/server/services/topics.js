// Topics: posts grouped by their #tags. Public reads, like search.
import { prisma } from "../../lib/db.js";
import { searchTerm } from "../../lib/validation.js";
import { postInclude } from "./posts.js";
import { serializePost } from "../serialize.js";

// A hashtag can't hold spaces or dots, so "Next.js" is also written #nextjs and
// "Tailwind CSS" #tailwindcss. Match a topic under each spelling.
function topicSlugs(topic) {
  const lower = topic.toLowerCase();
  return [...new Set([lower, lower.replace(/\s+/g, "-"), lower.replace(/[\s.-]+/g, "")])];
}

// Newest posts tagged with `topic` (a label such as "Next.js", or its slug).
export async function listTopicPosts(viewer, topic, { limit = 20 } = {}) {
  const term = searchTerm(topic);
  if (!term) return [];
  const posts = await prisma.post.findMany({
    where: { tags: { some: { slug: { in: topicSlugs(term) } } } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(Number(limit) || 20, 1), 50),
    include: postInclude(viewer?.id ?? null),
  });
  return posts.map(serializePost);
}

// The topics with the most posts; tags no post uses are left out.
export async function listPopularTopics({ limit = 12 } = {}) {
  const tags = await prisma.tag.findMany({
    where: { posts: { some: {} } },
    orderBy: [{ posts: { _count: "desc" } }, { label: "asc" }],
    take: Math.min(Math.max(Number(limit) || 12, 1), 50),
    select: { label: true, _count: { select: { posts: true } } },
  });
  return tags.map((tag) => ({ name: tag.label, posts: tag._count.posts }));
}
