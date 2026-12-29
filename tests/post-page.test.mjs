import { test } from "node:test";
import assert from "node:assert/strict";
import { getSamplePost } from "../src/lib/developers.js";
import { paths } from "../src/lib/paths.js";
import { currentValue, now, publishChange } from "../src/lib/post-sync.js";
import { excerpt, parsePostId } from "../src/lib/validation.js";

test("a post id from the URL is checked before use", () => {
  assert.equal(parsePostId("post-1"), "post-1");
  assert.equal(parsePostId("cmy8cdmli0009lsf4u3l2f0em"), "cmy8cdmli0009lsf4u3l2f0em");
  for (const bad of ["", "a b", "%3Cscript%3E", "../x", "a".repeat(65), undefined, ["post-1"]]) {
    assert.equal(parsePostId(bad), null);
  }
  assert.equal(paths.post("post-1"), "/posts/post-1");
});

test("excerpt puts text on one line and cuts it without splitting an emoji", () => {
  assert.equal(excerpt("one\n\n two", 20), "one two");
  assert.equal(excerpt("abcdef", 4), "abc…");
  assert.equal(excerpt("ab👍👍👍", 4), "ab👍…");
  assert.equal(excerpt(null, 5), "");
});

test("a sample post comes with its author and comments", () => {
  assert.equal(getSamplePost("post-1").author.username, "priyacodes");
  assert.equal(getSamplePost("post-1").comments.length, 3);
  assert.equal(getSamplePost("nope"), null);
});

test("a change reaches copies already on screen; later copies trust the server", () => {
  const before = now();
  assert.equal(currentValue("p:like", before, 1), 1);
  publishChange("p:like", 2);
  assert.equal(currentValue("p:like", before, 1), 2);
  assert.equal(currentValue("p:like", now(), 5), 5);
  assert.equal(currentValue("other:like", before, 1), 1);
});
