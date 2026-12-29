// Post service: server-side database queries and mutations for posts.
// Pure async functions over Prisma (no Next.js APIs), so they're testable in
// plain Node and reused by both route handlers and server actions.
import { prisma } from "../../lib/db.js";
import { extractHashtags, POST_TYPES } from "../../lib/validation.js";
import { createPostSchema, updatePostSchema, parse } from "../../lib/schemas.js";
import { forbidden, notFound } from "../errors.js";
import { serializePost } from "../serialize.js";

const FEED_LIMIT = 20;

// Include that gives serializePost everything it needs, scoped to one viewer.
// With no viewer (logged-out read) the per-viewer filters are omitted entirely
// — Prisma rejects `userId: null` on a required field — so serializePost sees
// no likes/bookmarks arrays and reports both flags false.
export function postInclude(viewerId) {
  return {
    author: true,
    tags: true,
    _count: { select: { likes: true, comments: { where: { deletedAt: null } } } },
    // Poll (Milestone 19): options in author order with per-option counts, the
    // total count, and — for a signed-in viewer — which option they picked.
    poll: {
      include: {
        options: {
          orderBy: { position: "asc" },
          include: { _count: { select: { votes: true } } },
        },
        _count: { select: { votes: true } },
        ...(viewerId ? { votes: { where: { userId: viewerId }, select: { optionId: true } } } : {}),
      },
    },
    ...(viewerId
      ? {
          likes: { where: { userId: viewerId }, select: { type: true } },
          bookmarks: { where: { userId: viewerId }, select: { userId: true } },
        }
      : {}),
  };
}

// Rows fetched with postInclude, as JSON, with how many of each reaction each
// has: one query for the whole list, and none when nothing has a reaction.
export async function serializePosts(rows) {
  const ids = rows.filter((row) => row._count.likes > 0).map((row) => row.id);
  const groups = ids.length
    ? await prisma.like.groupBy({ by: ["postId", "type"], where: { postId: { in: ids } }, _count: true })
    : [];
  const reactions = new Map(ids.map((id) => [id, {}]));
  for (const { postId, type, _count } of groups) reactions.get(postId)[type] = _count;
  return rows.map((row) => serializePost(row, reactions.get(row.id)));
}

const slugify = (label) => label.toLowerCase().replace(/\s+/g, "-");

// Hashtags in the content become Tag rows (created on demand) to connect.
async function connectTagsFromContent(content) {
  const labels = extractHashtags(content);
  for (const label of labels) {
    const slug = slugify(label);
    await prisma.tag.upsert({ where: { slug }, update: { label }, create: { slug, label } });
  }
  return labels.map((label) => ({ slug: slugify(label) }));
}

// Newest-first feed, keyset-paginated by id. `cursor` is the last post id seen.
export async function listFeed(viewer, { cursor, limit = FEED_LIMIT } = {}) {
  const take = Math.min(Math.max(Number(limit) || FEED_LIMIT, 1), 50);
  const posts = await prisma.post.findMany({
    orderBy: { createdAt: "desc" },
    take: take + 1, // one extra to detect the next page
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: postInclude(viewer?.id ?? null), // viewer null for logged-out reads
  });
  const hasMore = posts.length > take;
  const page = hasMore ? posts.slice(0, take) : posts;
  return {
    posts: await serializePosts(page),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

// A developer's own posts, newest-first. Used by the signed-in user's profile
// (Milestone 8). Read-only: returns the same serialized shape as the feed.
export async function listByAuthor(viewer, username, { limit = 20 } = {}) {
  const take = Math.min(Math.max(Number(limit) || 20, 1), 50);
  const posts = await prisma.post.findMany({
    where: { author: { username } },
    orderBy: { createdAt: "desc" },
    take,
    include: postInclude(viewer?.id ?? null),
  });
  return serializePosts(posts);
}

export async function getPost(viewer, id) {
  const post = await prisma.post.findUnique({ where: { id }, include: postInclude(viewer?.id ?? null) });
  if (!post) throw notFound("Post not found.");
  return (await serializePosts([post]))[0];
}

export async function createPost(author, input) {
  const data = parse(createPostSchema, input);
  const tags = await connectTagsFromContent(data.content);
  const post = await prisma.post.create({
    data: {
      content: data.content,
      images: data.images,
      type: data.type,
      authorId: author.id,
      tags: { connect: tags },
      // Attach a poll with its options in author order (Milestone 19).
      poll: data.poll
        ? {
            create: {
              options: {
                create: data.poll.options.map((text, index) => ({ text, position: index })),
              },
            },
          }
        : undefined,
    },
    include: postInclude(author.id),
  });
  return serializePost(post);
}

export async function updatePost(user, id, input) {
  const data = parse(updatePostSchema, input);
  const existing = await prisma.post.findUnique({ where: { id }, select: { authorId: true } });
  if (!existing) throw notFound("Post not found.");
  // Ownership is enforced on the server, never trusted from the client.
  if (existing.authorId !== user.id) throw forbidden("You can only edit your own posts.");

  const tags = await connectTagsFromContent(data.content);
  const post = await prisma.post.update({
    where: { id },
    data: {
      content: data.content,
      tags: { set: tags },
      ...(data.type ? { type: data.type } : {}), // only change type when provided
    },
    include: postInclude(user.id),
  });
  return (await serializePosts([post]))[0];
}

// Content-management overview: how many posts of each type exist. Returns an
// object keyed by every PostType (zero-filled), so callers get a stable shape.
export async function countsByType() {
  const grouped = await prisma.post.groupBy({ by: ["type"], _count: { _all: true } });
  const counts = Object.fromEntries(POST_TYPES.map((t) => [t, 0]));
  for (const row of grouped) counts[row.type] = row._count._all;
  return counts;
}

export async function deletePost(user, id) {
  const existing = await prisma.post.findUnique({ where: { id }, select: { authorId: true } });
  if (!existing) throw notFound("Post not found.");
  // Owner can delete their own; an ADMIN can delete any post (moderation).
  if (existing.authorId !== user.id && user.accountRole !== "ADMIN") {
    throw forbidden("You can only delete your own posts.");
  }
  await prisma.post.delete({ where: { id } }); // comments/likes cascade
  return { id };
}
