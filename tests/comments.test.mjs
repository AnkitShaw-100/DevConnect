import { test } from "node:test";
import assert from "node:assert/strict";
import { buildThreads, countComments } from "../src/lib/comments.js";
import { createCommentSchema, parse } from "../src/lib/schemas.js";

const comment = (id, parentId = null, extra = {}) => ({
  id,
  parentId,
  deleted: false,
  author: { username: `by-${id}` },
  ...extra,
});
const shape = (threads) => threads.map((t) => [t.id, t.replies.map((r) => [r.id, r.replyTo])]);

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

test("input: a comment can name the one it answers", () => {
  assert.equal(parse(createCommentSchema, { content: "hi", parentId: "abc" }).parentId, "abc");
  assert.equal(parse(createCommentSchema, { content: "hi" }).parentId, undefined);
  assert.throws(() => parse(createCommentSchema, { content: "hi", parentId: "x".repeat(51) }));
});
