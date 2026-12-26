// Integration test for Milestone 17: posts persist attached image/GIF URLs and
// serialize them back. Needs a migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
//
// Throwaway "m17_" user/posts; cleaned up before and after so seeded data stays.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";

let author;

async function cleanup() {
  await prisma.user.deleteMany({ where: { username: { startsWith: "m17_" } } });
}

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  await cleanup();
  author = await prisma.user.create({
    data: {
      username: `m17_author_${Date.now()}`,
      name: "M17 Author",
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700",
    },
  });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

test("createPost persists image URLs and serializePost returns them", async () => {
  const images = [
    "https://qgruwgqkbstrkemvgphf.supabase.co/storage/v1/object/public/post-media/posts/a.png",
    "https://media.tenor.com/abc/sample.gif",
  ];
  const post = await posts.createPost(author, { content: "shipping with media", images });
  assert.deepEqual(post.images, images);

  const fetched = await posts.getPost(author, post.id);
  assert.deepEqual(fetched.images, images);
});

test("a post with only images (no text) is allowed", async () => {
  const images = ["https://example.com/pic.webp"];
  const post = await posts.createPost(author, { content: "", images });
  assert.equal(post.content, "");
  assert.deepEqual(post.images, images);
});

// parse() collapses Zod field messages into a single 400 "Invalid input." —
// so these assert the rejection + 400 status, not the per-field wording.
const isBadRequest = (err) => err?.status === 400 || /invalid input/i.test(err?.message ?? "");

test("more than the max number of images is rejected", async () => {
  const tooMany = Array.from({ length: 5 }, (_, i) => `https://example.com/${i}.png`);
  await assert.rejects(
    () => posts.createPost(author, { content: "too many", images: tooMany }),
    isBadRequest
  );
});

test("an unsafe (script-bearing) image URL is rejected", async () => {
  await assert.rejects(
    () => posts.createPost(author, { content: "xss", images: ["javascript:alert(1)"] }),
    isBadRequest
  );
});
