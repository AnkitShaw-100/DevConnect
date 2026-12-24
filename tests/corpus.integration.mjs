// Integration tests for Milestone 9: Post.type + corpus ingestion (Role 1).
// Needs a migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
//
// Uses an isolated fixture (ids/handles/subreddits prefixed "itest") and cleans
// it up before and after, so the seeded demo data and its exact counts stay
// intact (the lesson from Milestone 7/8).
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import { ingestCorpus } from "../src/server/services/corpus.js";

const FIXTURE = [
  { externalId: "itest-1", subreddit: "itestreact", author: "itest_mira", authorName: "Mira", content: "Container queries are great.", type: "TEXT" },
  { externalId: "itest-2", subreddit: "itestreact", author: "itest_koda", content: "How do I debounce effects?" }, // inferred QUESTION
  { externalId: "itest-3", subreddit: "itestnode", author: "itest_mira", content: "```js\nawait pipeline(a, b);\n```", type: "CODE" },
  { externalId: "itest-4", subreddit: "itestnode", author: "itest_koda", content: "I just launched a tiny tool.", type: "SHOWCASE" },
];

async function cleanup() {
  await prisma.post.deleteMany({ where: { id: { startsWith: "corpus-itest" } } });
  await prisma.user.deleteMany({ where: { username: { startsWith: "itest_" } } });
  await prisma.tag.deleteMany({ where: { slug: { startsWith: "itest" } } });
}

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  await cleanup();
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

test("ingestCorpus creates posts, authors and topic tags with inferred types", async () => {
  const result = await ingestCorpus(FIXTURE);
  assert.equal(result.ingested, 4);
  assert.equal(result.users, 2); // itest_mira, itest_koda
  assert.equal(result.tags, 2); // itestreact, itestnode

  const q = await prisma.post.findUniqueOrThrow({
    where: { id: "corpus-itest-2" },
    include: { tags: true, author: true },
  });
  assert.equal(q.type, "QUESTION"); // inferred from "How do I ...?"
  assert.equal(q.author.username, "itest_koda");
  assert.equal(q.tags.length, 1);
  assert.equal(q.tags[0].slug, "itestreact");

  const code = await prisma.post.findUniqueOrThrow({ where: { id: "corpus-itest-3" } });
  assert.equal(code.type, "CODE");

  // Corpus authors are login-less (can't sign in).
  const author = await prisma.user.findUniqueOrThrow({ where: { username: "itest_mira" } });
  assert.equal(author.passwordHash, null);
  assert.equal(author.email, null);
});

test("ingestCorpus is idempotent — re-running does not duplicate", async () => {
  await ingestCorpus(FIXTURE);
  await ingestCorpus(FIXTURE);
  const count = await prisma.post.count({ where: { id: { startsWith: "corpus-itest" } } });
  assert.equal(count, 4);
  const users = await prisma.user.count({ where: { username: { startsWith: "itest_" } } });
  assert.equal(users, 2);
});

test("ingestCorpus skips malformed records", async () => {
  const result = await ingestCorpus([
    ...FIXTURE,
    { externalId: "itest-bad", author: "itest_koda", content: "no subreddit" },
    { subreddit: "itestreact", author: "itest_koda", content: "no id" },
    null,
  ]);
  assert.equal(result.records, 7);
  assert.equal(result.ingested, 4); // only the valid four
});

test("createPost persists and serializes an explicit type", async () => {
  const user = await prisma.user.findUniqueOrThrow({ where: { username: "jordanlee" } });
  const created = await posts.createPost(user, { content: "A question for the feed?", type: "QUESTION" });
  try {
    assert.equal(created.type, "QUESTION");
    const row = await prisma.post.findUniqueOrThrow({ where: { id: created.id } });
    assert.equal(row.type, "QUESTION");
  } finally {
    await prisma.post.delete({ where: { id: created.id } });
  }
});

test("updatePost can change the type, defaults stay TEXT otherwise", async () => {
  const user = await prisma.user.findUniqueOrThrow({ where: { username: "jordanlee" } });
  const created = await posts.createPost(user, { content: "plain update" });
  try {
    assert.equal(created.type, "TEXT"); // default
    const updated = await posts.updatePost(user, created.id, { content: "now code", type: "CODE" });
    assert.equal(updated.type, "CODE");
    // Omitting type on a later update leaves it unchanged.
    const again = await posts.updatePost(user, created.id, { content: "still code" });
    assert.equal(again.type, "CODE");
  } finally {
    await prisma.post.delete({ where: { id: created.id } });
  }
});

test("countsByType returns a zero-filled count for every type", async () => {
  await ingestCorpus(FIXTURE);
  const counts = await posts.countsByType();
  assert.deepEqual(Object.keys(counts).sort(), ["CODE", "QUESTION", "SHOWCASE", "TEXT"]);
  for (const v of Object.values(counts)) assert.equal(typeof v, "number");
  // The fixture contributed at least one of each of these.
  assert.ok(counts.QUESTION >= 1 && counts.CODE >= 1 && counts.SHOWCASE >= 1 && counts.TEXT >= 1);
});
