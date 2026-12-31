// Unit tests for post-type inference and the corpus normalisers. Pure logic,
// no database, so they run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { POST_TYPES, inferPostType } from "../src/lib/validation.js";
import { subredditToTag, authorToUsername, normalizeRecord } from "../src/lib/corpus-normalize.js";

test("POST_TYPES holds the four known types", () => {
  assert.deepEqual([...POST_TYPES].sort(), ["CODE", "QUESTION", "SHOWCASE", "TEXT"]);
});

test("inferPostType: CODE wins on fences and code-ish text", () => {
  assert.equal(inferPostType("```js\nconst x = 1;\n```"), "CODE");
  assert.equal(inferPostType("const handler = () => doThing();"), "CODE");
  assert.equal(inferPostType("SELECT * FROM posts;"), "CODE");
});

test("inferPostType: code words in ordinary sentences are not CODE", () => {
  assert.equal(inferPostType("Is it still worth learning about class components?"), "QUESTION");
  assert.equal(inferPostType("How to import .csv files\n\nI wrote a function to let me do it."), "QUESTION");
  assert.equal(inferPostType("My steps:\n1. find a component (or make one) that fits;\n2. test it;"), "TEXT");
  assert.equal(inferPostType("Hello guys;\n\nI use public cloud const and var a lot."), "TEXT");
});

test("inferPostType: code inside a longer post is still CODE", () => {
  assert.equal(inferPostType("Can I do this?\n\nint size = vector.size();\n\nThanks"), "CODE");
  assert.equal(inferPostType("Why does this fail?\nfunction add(a, b) {\n  return a + b\n}"), "CODE");
  assert.equal(inferPostType("def add(a, b):\n    return a + b"), "CODE");
  assert.equal(inferPostType('import { useState } from "react"'), "CODE");
});

test("inferPostType: QUESTION on a direct question", () => {
  assert.equal(inferPostType("How do I debounce an input?"), "QUESTION");
  assert.equal(inferPostType("Is this the right pattern for caching?"), "QUESTION");
});

test("inferPostType: SHOWCASE on 'I built/launched X'", () => {
  assert.equal(inferPostType("I just launched my first side project today."), "SHOWCASE");
  assert.equal(inferPostType("Introducing a tiny CLI I made this weekend."), "SHOWCASE");
});

test("inferPostType: plain updates fall back to TEXT", () => {
  assert.equal(inferPostType("Container queries really changed how I build layouts."), "TEXT");
  assert.equal(inferPostType(""), "TEXT");
  assert.equal(inferPostType(undefined), "TEXT");
});

test("subredditToTag: strips r/ and lowercases to a safe slug", () => {
  assert.deepEqual(subredditToTag("r/ReactJS"), { slug: "reactjs", label: "ReactJS" });
  assert.deepEqual(subredditToTag("Golang"), { slug: "golang", label: "Golang" });
  assert.deepEqual(subredditToTag("  /r/node  "), { slug: "node", label: "node" });
});

test("authorToUsername: normalises a handle", () => {
  assert.equal(authorToUsername("u/Mira_Builds"), "mira_builds");
  assert.equal(authorToUsername("Sam Rivers!"), "samrivers");
  assert.equal(authorToUsername(""), "");
});

test("normalizeRecord: builds a stable post id, joins title+body, infers type", () => {
  const n = normalizeRecord({
    externalId: "abc",
    subreddit: "rust",
    author: "ferris_fan",
    title: "Borrow checker",
    content: "It finally clicked.",
  });
  assert.equal(n.postId, "corpus-abc");
  assert.equal(n.username, "ferris_fan");
  assert.equal(n.tagSlug, "rust");
  assert.equal(n.content, "Borrow checker\n\nIt finally clicked.");
  assert.equal(n.type, "TEXT");
});

test("normalizeRecord: explicit valid type wins, invalid type is inferred", () => {
  assert.equal(
    normalizeRecord({ externalId: "1", subreddit: "x", author: "a", content: "hi", type: "SHOWCASE" }).type,
    "SHOWCASE"
  );
  assert.equal(
    normalizeRecord({ externalId: "2", subreddit: "x", author: "a", content: "How do I?", type: "bogus" }).type,
    "QUESTION"
  );
});

test("normalizeRecord: rejects records missing author, subreddit, text or id", () => {
  assert.equal(normalizeRecord({ externalId: "1", subreddit: "x", content: "hi" }), null); // no author
  assert.equal(normalizeRecord({ externalId: "1", author: "a", content: "hi" }), null); // no subreddit
  assert.equal(normalizeRecord({ externalId: "1", subreddit: "x", author: "a", content: "  " }), null); // no text
  assert.equal(normalizeRecord({ subreddit: "x", author: "a", content: "hi" }), null); // no externalId
  assert.equal(normalizeRecord(null), null);
});
