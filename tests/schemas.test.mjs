// Unit tests for the server Zod schemas. No database, so they run with
// `npm test`. These are the server's input contract.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createPostSchema,
  updatePostSchema,
  createCommentSchema,
  updateProfileSchema,
  interestsSchema,
  sendMessageSchema,
  createConversationSchema,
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

test("createPostSchema: safe image URL schemes are accepted", () => {
  for (const url of [
    "https://cdn.example.com/a.png",
    "http://example.com/b.jpg",
    "/uploads/c.webp",
    "blob:https://app/local",
    "data:image/png;base64,AAAA",
  ]) {
    const data = parse(createPostSchema, { content: "hi", images: [url] });
    assert.deepEqual(data.images, [url], `expected ${url} to be accepted`);
  }
});

test("createPostSchema: dangerous image URL schemes are rejected (sanitization)", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.com/x.png",
    "notaurl.png", // no scheme and not app-relative
  ]) {
    assert.throws(
      () => parse(createPostSchema, { content: "hi", images: [url] }),
      (e) => Boolean(e.details.images),
      `expected ${url} to be rejected`
    );
  }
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

test("createPostSchema: type defaults to TEXT and only accepts known values", () => {
  assert.equal(parse(createPostSchema, { content: "hi" }).type, "TEXT");
  assert.equal(parse(createPostSchema, { content: "hi", type: "QUESTION" }).type, "QUESTION");
  assert.throws(() => parse(createPostSchema, { content: "hi", type: "RANT" }));
  assert.throws(() => parse(createPostSchema, { content: "hi", type: "text" })); // case-sensitive
});

test("updatePostSchema: type is optional but validated when present", () => {
  assert.equal(parse(updatePostSchema, { content: "x" }).type, undefined);
  assert.equal(parse(updatePostSchema, { content: "x", type: "CODE" }).type, "CODE");
  assert.throws(() => parse(updatePostSchema, { content: "x", type: "nope" }));
});

test("createPostSchema: a poll with 2–4 options is accepted and trimmed", () => {
  const data = parse(createPostSchema, { poll: { options: ["  Yes ", "No"] } });
  assert.deepEqual(data.poll.options, ["Yes", "No"]);
  assert.equal(data.content, "");

  const four = parse(createPostSchema, { content: "pick", poll: { options: ["a", "b", "c", "d"] } });
  assert.equal(four.poll.options.length, 4);
});

test("createPostSchema: a poll needs at least the minimum options and at most the max", () => {
  assert.throws(
    () => parse(createPostSchema, { poll: { options: ["only one"] } }),
    (e) => Boolean(e.details.poll)
  );
  const tooMany = Array.from({ length: LIMITS.maxPollOptions + 1 }, (_, i) => `o${i}`);
  assert.throws(
    () => parse(createPostSchema, { poll: { options: tooMany } }),
    (e) => Boolean(e.details.poll)
  );
});

test("createPostSchema: poll options can't be empty or over length", () => {
  assert.throws(() => parse(createPostSchema, { poll: { options: ["ok", "   "] } }));
  assert.throws(
    () => parse(createPostSchema, { poll: { options: ["ok", "x".repeat(LIMITS.pollOptionLength + 1)] } })
  );
});

test("createPostSchema: a poll and images are mutually exclusive", () => {
  assert.throws(
    () => parse(createPostSchema, { images: ["blob:a"], poll: { options: ["a", "b"] } }),
    (e) => Boolean(e.details.poll)
  );
});

test("createCommentSchema: required and length-limited", () => {
  assert.equal(parse(createCommentSchema, { content: " hi " }).content, "hi");
  assert.throws(() => parse(createCommentSchema, { content: "" }));
  assert.throws(() => parse(createCommentSchema, { content: "c".repeat(LIMITS.commentLength + 1) }));
});

test("updateProfileSchema: trims, defaults optional fields, keeps skills", () => {
  const data = parse(updateProfileSchema, {
    name: "  Jordan Lee  ",
    bio: "  Building things.  ",
    skills: ["React", " Node.js "],
  });
  assert.equal(data.name, "Jordan Lee");
  assert.equal(data.bio, "Building things.");
  assert.equal(data.role, ""); // defaulted
  assert.equal(data.location, ""); // defaulted
  assert.deepEqual(data.skills, ["React", " Node.js "].map((s) => s.trim()));
});

test("updateProfileSchema: name is required and fields are length-limited", () => {
  assert.throws(() => parse(updateProfileSchema, {}), (e) => Boolean(e.details.name));
  assert.throws(() => parse(updateProfileSchema, { name: "   " }), (e) => Boolean(e.details.name));
  assert.throws(
    () => parse(updateProfileSchema, { name: "ok", bio: "x".repeat(LIMITS.bioLength + 1) }),
    (e) => Boolean(e.details.bio)
  );
  const skills = Array.from({ length: LIMITS.maxSkills + 1 }, (_, i) => `s${i}`);
  assert.throws(
    () => parse(updateProfileSchema, { name: "ok", skills }),
    (e) => Boolean(e.details.skills)
  );
});

test("sendMessageSchema: content is required, trimmed and length-limited", () => {
  assert.equal(parse(sendMessageSchema, { content: "  hi  " }).content, "hi");
  assert.throws(() => parse(sendMessageSchema, { content: "   " }));
  assert.throws(() => parse(sendMessageSchema, {}));
  assert.throws(
    () => parse(sendMessageSchema, { content: "x".repeat(LIMITS.messageLength + 1) })
  );
});

test("createConversationSchema: needs 1+ members, caps group size, title optional", () => {
  const dm = parse(createConversationSchema, { memberIds: ["u1"] });
  assert.deepEqual(dm.memberIds, ["u1"]);
  assert.equal(dm.title, ""); // defaulted

  const group = parse(createConversationSchema, { memberIds: ["u1", "u2"], title: "  Squad " });
  assert.equal(group.title, "Squad");

  assert.throws(
    () => parse(createConversationSchema, { memberIds: [] }),
    (e) => Boolean(e.details.memberIds)
  );
  const tooMany = Array.from({ length: LIMITS.maxConversationMembers }, (_, i) => `u${i}`);
  assert.throws(
    () => parse(createConversationSchema, { memberIds: tooMany }),
    (e) => Boolean(e.details.memberIds)
  );
  assert.throws(
    () =>
      parse(createConversationSchema, {
        memberIds: ["u1"],
        title: "x".repeat(LIMITS.groupTitleLength + 1),
      }),
    (e) => Boolean(e.details.title)
  );
});

test("interestsSchema: accepts tag slugs, defaults to empty, limits count", () => {
  assert.deepEqual(parse(interestsSchema, {}).interests, []);
  assert.deepEqual(parse(interestsSchema, { interests: ["react", "next.js", "c++"] }).interests, [
    "react",
    "next.js",
    "c++",
  ]);
  const many = Array.from({ length: LIMITS.maxInterests + 1 }, (_, i) => `t${i}`);
  assert.throws(() => parse(interestsSchema, { interests: many }), (e) => Boolean(e.details.interests));
});

test("interestsSchema: rejects malformed slugs", () => {
  assert.throws(() => parse(interestsSchema, { interests: ["Has Space"] }));
  assert.throws(() => parse(interestsSchema, { interests: ["UPPER"] }));
  assert.throws(() => parse(interestsSchema, { interests: [""] }));
});
