// Comment service: list and create comments for a post.
import { prisma } from "../../lib/db.js";
import { createCommentSchema, parse } from "../../lib/schemas.js";
import { notFound } from "../errors.js";
import { serializeComment } from "../serialize.js";

async function assertPostExists(postId) {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
  if (!post) throw notFound("Post not found.");
}

export async function listComments(postId) {
  await assertPostExists(postId);
  const comments = await prisma.comment.findMany({
    where: { postId },
    orderBy: { createdAt: "asc" },
    include: { author: true },
  });
  return comments.map(serializeComment);
}

export async function addComment(author, postId, input) {
  await assertPostExists(postId);
  const data = parse(createCommentSchema, input);
  const comment = await prisma.comment.create({
    data: { content: data.content, postId, authorId: author.id },
    include: { author: true },
  });
  return serializeComment(comment);
}
