// Integration tests for Milestone 10: social interactions — like / comment /
// bookmark / follow, with dedupe (idempotency) and consistency (counts +
// cascade). Needs a migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
//
// All actors/posts are throwaway (username prefix "m10_"); deleting the users
// cascades every post/comment/like/bookmark/follow they touched, so the seeded
// demo data stays intact.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import * as likes from "../src/server/services/likes.js";
import * as follows from "../src/server/services/follows.js";
import * as bookmarks from "../src/server/services/bookmarks.js";
import { addComment, deleteComment } from "../src/server/services/comments.js";

let author, commenter, stranger, admin;

async function makeUser(suffix, accountRole = "USER") {
  return prisma.user.create({
    data: {
      username: `m10_${suffix}_${Date.now()}`,
      name: `M10 ${suffix}`,
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700",
      accountRole,
    },
  });
}

async function cleanup() {
  // Post.author / Comment.author / Like.user / Bookmark.user / Follow.* all
  // cascade on user delete, so this removes everything these actors created.
  await prisma.user.deleteMany({ where: { username: { startsWith: "m10_" } } });
}

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  await cleanup();
  [author, commenter, stranger, admin] = await Promise.all([
    makeUser("author"),
    makeUser("commenter"),
    makeUser("stranger"),
    makeUser("admin", "ADMIN"),
  ]);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

async function newPost(content = "a post #Test") {
  return posts.createPost(author, { content });
}

test("like dedupes via the composite key; unlike is idempotent", async () => {
  const post = await newPost();
  const a = await likes.likePost(commenter, post.id);
  assert.equal(a.likes, 1);
  assert.equal(a.likedByViewer, true);
  const b = await likes.likePost(commenter, post.id); // again
  assert.equal(b.likes, 1); // not 2 — deduped

  const c = await likes.unlikePost(commenter, post.id);
  assert.equal(c.likes, 0);
  assert.equal(c.likedByViewer, false);
  const d = await likes.unlikePost(commenter, post.id); // again, absent
  assert.equal(d.likes, 0); // no error
});

test("bookmark is idempotent and private; listBookmarkedPosts reflects it", async () => {
  const post = await newPost();
  const a = await bookmarks.bookmarkPost(commenter, post.id);
  assert.equal(a.bookmarkedByViewer, true);
  await bookmarks.bookmarkPost(commenter, post.id); // again — deduped by PK
  const count = await prisma.bookmark.count({ where: { userId: commenter.id, postId: post.id } });
  assert.equal(count, 1);

  const mine = await bookmarks.listBookmarkedPosts(commenter);
  assert.ok(mine.some((p) => p.id === post.id));
  // Private: a different user doesn't see it as bookmarked.
  const others = await bookmarks.listBookmarkedPosts(stranger);
  assert.ok(!others.some((p) => p.id === post.id));

  const off = await bookmarks.unbookmarkPost(commenter, post.id);
  assert.equal(off.bookmarkedByViewer, false);
  await bookmarks.unbookmarkPost(commenter, post.id); // idempotent
});

test("follow dedupes; self-follow rejected; unfollow idempotent", async () => {
  const a = await follows.followUser(commenter, author.username);
  assert.equal(a.followers, 1);
  assert.equal(a.followingByViewer, true);
  const b = await follows.followUser(commenter, author.username); // again
  assert.equal(b.followers, 1); // deduped

  await assert.rejects(() => follows.followUser(author, author.username), /yourself/i);

  const c = await follows.unfollowUser(commenter, author.username);
  assert.equal(c.followers, 0);
  await follows.unfollowUser(commenter, author.username); // idempotent, no error
});

test("interacting with a missing post is a 404", async () => {
  await assert.rejects(() => likes.likePost(commenter, "does-not-exist"), /not found/i);
  await assert.rejects(() => bookmarks.bookmarkPost(commenter, "does-not-exist"), /not found/i);
  await assert.rejects(() => addComment(commenter, "does-not-exist", { content: "hi" }), /not found/i);
});

test("comment delete: comment author, post author, and admin can; stranger cannot", async () => {
  const post = await newPost();
  const c1 = await addComment(commenter, post.id, { content: "first" });
  const c2 = await addComment(commenter, post.id, { content: "second" });
  const c3 = await addComment(commenter, post.id, { content: "third" });

  // Stranger (not author of comment or post, not admin) is forbidden.
  await assert.rejects(() => deleteComment(stranger, c1.id), /can't delete/i);

  // Comment author can delete their own.
  const r1 = await deleteComment(commenter, c1.id);
  assert.equal(r1.id, c1.id);

  // Post author can moderate a comment on their post.
  const r2 = await deleteComment(author, c2.id);
  assert.equal(r2.postId, post.id);

  // Admin can delete any.
  await deleteComment(admin, c3.id);

  // Deleting a missing comment is a 404.
  await assert.rejects(() => deleteComment(admin, "nope"), /not found/i);

  const remaining = await prisma.comment.count({ where: { postId: post.id } });
  assert.equal(remaining, 0);
});

test("deleting a post cascades its comments, likes and bookmarks", async () => {
  const post = await newPost("to be deleted");
  await addComment(commenter, post.id, { content: "c" });
  await likes.likePost(commenter, post.id);
  await bookmarks.bookmarkPost(commenter, post.id);

  await posts.deletePost(author, post.id);

  const [c, l, b, p] = await Promise.all([
    prisma.comment.count({ where: { postId: post.id } }),
    prisma.like.count({ where: { postId: post.id } }),
    prisma.bookmark.count({ where: { postId: post.id } }),
    prisma.post.findUnique({ where: { id: post.id } }),
  ]);
  assert.equal(c, 0);
  assert.equal(l, 0);
  assert.equal(b, 0);
  assert.equal(p, null);
});
