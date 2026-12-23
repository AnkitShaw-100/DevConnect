// Unit tests for Milestone 7 auth building blocks: password hashing and the
// register/login Zod schemas. No database needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../src/lib/password.js";
import { registerSchema, loginSchema } from "../src/lib/schemas.js";

test("password: hashes and verifies a correct password", async () => {
  const hash = await hashPassword("correct horse battery staple");
  assert.match(hash, /^scrypt:[0-9a-f]+:[0-9a-f]+$/);
  assert.equal(await verifyPassword("correct horse battery staple", hash), true);
});

test("password: rejects a wrong password", async () => {
  const hash = await hashPassword("secret-one");
  assert.equal(await verifyPassword("secret-two", hash), false);
});

test("password: two hashes of the same password differ (random salt)", async () => {
  const a = await hashPassword("same-password");
  const b = await hashPassword("same-password");
  assert.notEqual(a, b);
  assert.equal(await verifyPassword("same-password", a), true);
  assert.equal(await verifyPassword("same-password", b), true);
});

test("password: malformed or missing stored hash fails safely", async () => {
  assert.equal(await verifyPassword("x", ""), false);
  assert.equal(await verifyPassword("x", "plaintext"), false);
  assert.equal(await verifyPassword("x", "notscrypt:aa:bb"), false);
  assert.equal(await verifyPassword("x", null), false);
});

test("registerSchema: accepts a valid registration", () => {
  const result = registerSchema.safeParse({
    name: "Ada Lovelace",
    username: "ada_l",
    email: "Ada@Example.com",
    password: "supersecret",
  });
  assert.equal(result.success, true);
});

test("registerSchema: rejects short password, bad username, bad email", () => {
  assert.equal(
    registerSchema.safeParse({ name: "A", username: "ada", email: "a@b.co", password: "short" }).success,
    false
  );
  assert.equal(
    registerSchema.safeParse({ name: "A", username: "a!", email: "a@b.co", password: "longenough" }).success,
    false
  );
  assert.equal(
    registerSchema.safeParse({ name: "A", username: "ada", email: "nope", password: "longenough" }).success,
    false
  );
});

test("loginSchema: requires both email and password", () => {
  assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success, true);
  assert.equal(loginSchema.safeParse({ email: "", password: "x" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "" }).success, false);
});
