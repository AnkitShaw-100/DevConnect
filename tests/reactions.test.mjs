import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildThreads, countComments } from "../src/lib/comments.js";
import { REACTION_TYPES, moveReaction, rankReactions, totalReactions } from "../src/lib/reactions.js";
import { createCommentSchema, parse, reactionSchema } from "../src/lib/schemas.js";

const comment = (id, parentId = null, extra = {}) => ({
  id,
  parentId,
  deleted: false,
  author: { username: `by-${id}` },
  ...extra,
});
const shape = (threads) => threads.map((t) => [t.id, t.replies.map((r) => [r.id, r.replyTo])]);

test("the reactions match the database's list", () => {
  const schema = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
  const values = schema.match(/enum ReactionType \{([^}]*)\}/)[1].trim().split(/\s+/);
  assert.deepEqual(REACTION_TYPES, values);
});

test("reactions rank by use, and changing one moves a single count", () => {
  assert.deepEqual(rankReactions({ LIKE: 1, WOW: 3, FUNNY: 0 }).map((r) => r.type), ["WOW", "LIKE"]);
  assert.equal(totalReactions({ LIKE: 1, WOW: 3 }), 4);
  assert.deepEqual(moveReaction({ LIKE: 2 }, "LIKE", "WOW"), { LIKE: 1, WOW: 1 });
  assert.deepEqual(moveReaction({ LIKE: 1 }, "LIKE", null), { LIKE: 0 });
  assert.deepEqual(moveReaction({}, "LIKE", null), { LIKE: 0 }); // never below zero
});

test("replies at any depth sit under their top-level comment, in order", () => {
  const threads = buildThreads([comment("a"), comment("b"), comment("a1", "a"), comment("b1", "b"), comment("a2", "a1")]);
  assert.deepEqual(shape(threads), [
    ["a", [["a1", null], ["a2", "by-a1"]]],
    ["b", [["b1", null]]],
  ]);
});

test("deleted comments stay only while something needs them, and don't count", () => {
  const gone = { deleted: true, author: null };
  const list = [comment("a", null, gone), comment("a1", "a", gone), comment("a2", "a1"), comment("b", null, gone)];
  assert.deepEqual(shape(buildThreads(list)), [["a", [["a2", null]]]]);
  assert.equal(countComments(list), 1);
});

test("a reply whose parent is missing is shown on its own, and loops don't hang", () => {
  assert.deepEqual(shape(buildThreads([comment("x", "missing")])), [["x", []]]);
  assert.doesNotThrow(() => buildThreads([comment("p", "q"), comment("q", "p")]));
});

test("input: unknown reactions are refused; a like is the default", () => {
  assert.equal(parse(reactionSchema, {}).type, "LIKE");
  assert.throws(() => parse(reactionSchema, { type: "ANGRY" }));
  assert.equal(parse(createCommentSchema, { content: "hi" }).parentId, undefined);
  assert.throws(() => parse(createCommentSchema, { content: "hi", parentId: "x".repeat(51) }));
});
