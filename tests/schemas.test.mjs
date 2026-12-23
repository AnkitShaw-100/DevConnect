// Unit tests for the server Zod schemas. No database, so they run with
// `npm test`. These are the server's input contract.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createPostSchema,
  updatePostSchema,
  createCommentSchema,
  parse,
} from "../src/lib/schemas.js";
import { LIMITS } from "../src/lib/validation.js";

test("createPostSchema: text post is trimmed and valid", () => {
  const data = parse(createPostSchema, { content: "  Hello #React  " });
  assert.equal(data.content, "Hello #React");
  assert.deepEqual(data.images, []);
});

test("createPostSchema: image-only post is allowed", () => {
  const data = parse(createPostSchema, { content: "", images: ["blob:abc"] });
  assert.equal(data.content, "");
  assert.deepEqual(data.images, ["blob:abc"]);
});

test("createPostSchema: empty post is rejected with a field error", () => {
  assert.throws(
    () => parse(createPostSchema, {}),
    (error) => {
      assert.equal(error.name, "AppError");
      assert.equal(error.status, 400);
      assert.equal(error.code, "bad_request");
      assert.ok(error.details.content, "expected a content field error");
      return true;
    }
  );
});

test("createPostSchema: over-length content and too many images are rejected", () => {
  assert.throws(() => parse(createPostSchema, { content: "x".repeat(LIMITS.postLength + 1) }));
  const images = Array.from({ length: LIMITS.maxImages + 1 }, (_, i) => `blob:${i}`);
  assert.throws(() => parse(createPostSchema, { content: "hi", images }), (e) => Boolean(e.details.images));
});

test("createPostSchema: non-string content is rejected (not coerced)", () => {
  assert.throws(() => parse(createPostSchema, { content: 42 }));
});

test("updatePostSchema: content is required", () => {
  assert.equal(parse(updatePostSchema, { content: "edited" }).content, "edited");
  assert.throws(() => parse(updatePostSchema, { content: "   " }));
  assert.throws(() => parse(updatePostSchema, {}));
});

test("createCommentSchema: required and length-limited", () => {
  assert.equal(parse(createCommentSchema, { content: " hi " }).content, "hi");
  assert.throws(() => parse(createCommentSchema, { content: "" }));
  assert.throws(() => parse(createCommentSchema, { content: "c".repeat(LIMITS.commentLength + 1) }));
});
