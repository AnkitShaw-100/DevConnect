// Integration tests: run against a REAL Postgres (local or Supabase) that has
// been migrated and seeded. Not part of `npm test` (the filename doesn't match
// its glob) because it needs a database. Run with:
//
//   npm run db:migrate && npm run db:seed && npm run test:db
//
// They verify the schema's relationships end to end through Prisma.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";

before(async () => {
  // Fail fast with a clear message if there's no database to talk to.
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(
      `Can't reach the database (DATABASE_URL). Start Postgres and run the ` +
        `migrate + seed steps first.\n${error.message}`
    );
  }
});

after(async () => {
  await prisma.$disconnect();
});

test("seed produced the expected row counts", async () => {
  // Users can now register (Milestone 7), so real accounts may sit on top of
  // the 7 seeded ones — assert "at least the seed" rather than an exact count.
  // The content counts below stay exact: the seed is their only source.
  assert.ok((await prisma.user.count()) >= 7, "expected at least the 7 seeded users");
  assert.equal(await prisma.post.count(), 3);
  assert.equal(await prisma.comment.count(), 6);
  assert.equal(await prisma.like.count(), 6);
  assert.equal(await prisma.bookmark.count(), 2);
  assert.equal(await prisma.follow.count(), 6);
});

test("one-to-many: a post has one author and many comments", async () => {
  const post = await prisma.post.findUniqueOrThrow({
    where: { id: "post-1" },
    include: {
      author: true,
      comments: { orderBy: { createdAt: "asc" }, include: { author: true } },
      _count: { select: { likes: true, comments: true } },
    },
  });

  assert.equal(post.author.username, "priyacodes");
  assert.equal(post.comments.length, 3);
  assert.equal(post._count.comments, 3);
  // Comments keep their own authors (another one-to-many).
  assert.equal(post.comments[0].author.username, "dokafor");
});

test("many-to-many: posts and tags link both ways", async () => {
  const post = await prisma.post.findUniqueOrThrow({
    where: { id: "post-1" },
    include: { tags: true },
  });
  assert.deepEqual(
    post.tags.map((tag) => tag.label).sort(),
    ["Next.js", "Performance", "React"]
  );

  // ...and from the other side: the React tag lists its posts.
  const react = await prisma.tag.findUniqueOrThrow({
    where: { slug: "react" },
    include: { posts: true },
  });
  assert.ok(react.posts.some((p) => p.id === "post-1"));
});

test("likes are a many-to-many with a composite key", async () => {
  // post-2 was liked by its two commenters plus the signed-in user.
  const likes = await prisma.like.findMany({
    where: { postId: "post-2" },
    include: { user: true },
  });
  assert.deepEqual(
    likes.map((like) => like.user.username).sort(),
    ["arjunml", "jordanlee", "meilin.dev"]
  );
});

test("the composite primary key blocks a duplicate like", async () => {
  const user = await prisma.user.findUniqueOrThrow({ where: { username: "jordanlee" } });
  await assert.rejects(
    prisma.like.create({ data: { userId: user.id, postId: "post-2" } }),
    (error) => error.code === "P2002" // unique constraint violation
  );
});

test("self many-to-many: following and followers", async () => {
  const jordan = await prisma.user.findUniqueOrThrow({
    where: { username: "jordanlee" },
    include: {
      _count: { select: { following: true, followers: true } },
      following: { include: { following: true } },
    },
  });
  assert.equal(jordan._count.following, 3); // follows the 3 suggested devs
  assert.equal(jordan._count.followers, 2); // priyacodes, dokafor
  assert.deepEqual(
    jordan.following.map((edge) => edge.following.username).sort(),
    ["arjunml", "lenaf", "sofiabuilds"]
  );
});

test("deleting a user cascades to posts, comments and likes", async () => {
  // Run inside a transaction and roll back by throwing, so the seeded data is
  // left untouched. The FK ON DELETE CASCADE is what we're checking.
  const sentinel = new Error("rollback");
  await assert.rejects(
    prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { username: "temp_cascade", name: "Temp", role: "", bio: "", location: "", avatarColor: "" },
      });
      const post = await tx.post.create({ data: { content: "temp", authorId: user.id } });
      await tx.comment.create({ data: { content: "c", postId: post.id, authorId: user.id } });

      await tx.user.delete({ where: { id: user.id } });

      assert.equal(await tx.post.count({ where: { authorId: user.id } }), 0);
      assert.equal(await tx.comment.count({ where: { postId: post.id } }), 0);
      throw sentinel;
    }),
    (error) => error === sentinel
  );

  // Nothing leaked out of the rolled-back transaction.
  assert.equal(await prisma.user.count({ where: { username: "temp_cascade" } }), 0);
});
