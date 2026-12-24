// Comment service: list and create comments for a post.
import { prisma } from "../../lib/db.js";
import { createCommentSchema, parse } from "../../lib/schemas.js";
import { forbidden, notFound } from "../errors.js";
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

// Delete a comment. The comment's author can delete their own; the author of
// the POST can moderate comments on their post; an ADMIN can delete any.
// Ownership is enforced on the server, never trusted from the client.
export async function deleteComment(user, commentId) {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { id: true, authorId: true, postId: true, post: { select: { authorId: true } } },
  });
  if (!comment) throw notFound("Comment not found.");

  const isCommentAuthor = comment.authorId === user.id;
  const isPostAuthor = comment.post.authorId === user.id;
  const isAdmin = user.accountRole === "ADMIN";
  if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
    throw forbidden("You can't delete this comment.");
  }

  await prisma.comment.delete({ where: { id: commentId } });
  return { id: comment.id, postId: comment.postId };
}
