// Integration tests for Milestone 19: polls — creating a post with a poll,
// voting, vote-once enforcement, option-belongs-to-poll checks, and results.
// Needs a migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
//
// Actors use the username prefix "m19_"; deleting them cascades every post,
// poll, option and vote they touched, so seeded demo data stays intact.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import * as polls from "../src/server/services/polls.js";

let author, voterA, voterB;

async function makeUser(suffix) {
  return prisma.user.create({
    data: {
      username: `m19_${suffix}_${Date.now()}`,
      name: `M19 ${suffix}`,
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700",
    },
  });
}

async function cleanup() {
  await prisma.user.deleteMany({ where: { username: { startsWith: "m19_" } } });
}

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  await cleanup();
  [author, voterA, voterB] = await Promise.all([
    makeUser("author"),
    makeUser("voterA"),
    makeUser("voterB"),
  ]);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

async function newPoll(options = ["Tabs", "Spaces"]) {
  return posts.createPost(author, { content: "Which one? #poll", poll: { options } });
}

test("createPost attaches a poll with options in order, zero votes, no viewer vote", async () => {
  const post = await newPoll(["Tabs", "Spaces", "Both"]);
  assert.ok(post.poll, "expected a poll on the serialized post");
  assert.deepEqual(
    post.poll.options.map((o) => o.text),
    ["Tabs", "Spaces", "Both"]
  );
  assert.ok(post.poll.options.every((o) => o.votes === 0));
  assert.equal(post.poll.totalVotes, 0);
  assert.equal(post.poll.votedOptionId, null);
});

test("votePoll records a vote, bumps totals, and reports the viewer's choice", async () => {
  const post = await newPoll();
  const optionId = post.poll.options[0].id;

  const results = await polls.votePoll(voterA, post.poll.id, optionId);
  assert.equal(results.totalVotes, 1);
  assert.equal(results.votedOptionId, optionId);
  assert.equal(results.options.find((o) => o.id === optionId).votes, 1);

  // A second voter picking the other option bumps the total to 2.
  const other = post.poll.options[1].id;
  const r2 = await polls.votePoll(voterB, post.poll.id, other);
  assert.equal(r2.totalVotes, 2);
  assert.equal(r2.votedOptionId, other);

  // getPollResults for voterA still shows their original choice.
  const forA = await polls.getPollResults(voterA, post.poll.id);
  assert.equal(forA.votedOptionId, optionId);
  assert.equal(forA.totalVotes, 2);

  // A logged-out read reports no viewer vote.
  const anon = await polls.getPollResults(null, post.poll.id);
  assert.equal(anon.votedOptionId, null);
  assert.equal(anon.totalVotes, 2);
});

test("a user can vote only once per poll", async () => {
  const post = await newPoll();
  const [o1, o2] = post.poll.options;
  await polls.votePoll(voterA, post.poll.id, o1.id);
  await assert.rejects(() => polls.votePoll(voterA, post.poll.id, o2.id), /already voted/i);

  const count = await prisma.pollVote.count({ where: { pollId: post.poll.id, userId: voterA.id } });
  assert.equal(count, 1);
});

test("voting for an option from another poll is rejected", async () => {
  const a = await newPoll(["A1", "A2"]);
  const b = await newPoll(["B1", "B2"]);
  await assert.rejects(
    () => polls.votePoll(voterA, a.poll.id, b.poll.options[0].id),
    /not found/i
  );
  await assert.rejects(() => polls.votePoll(voterA, "missing-poll", "missing-option"), /not found/i);
});

test("deleting a post cascades its poll, options and votes", async () => {
  const post = await newPoll();
  await polls.votePoll(voterA, post.poll.id, post.poll.options[0].id);

  await posts.deletePost(author, post.id);

  const [poll, votes] = await Promise.all([
    prisma.poll.findUnique({ where: { id: post.poll.id } }),
    prisma.pollVote.count({ where: { pollId: post.poll.id } }),
  ]);
  assert.equal(poll, null);
  assert.equal(votes, 0);
});
