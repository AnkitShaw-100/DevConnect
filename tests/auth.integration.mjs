// Integration tests for the register service (needs a running database).
// Run with: npm run test:db
import "dotenv/config";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import { registerUser } from "../src/server/services/users.js";
import { verifyPassword } from "../src/lib/password.js";

const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const createdIds = [];

after(async () => {
  if (createdIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: createdIds } } });
  }
  await prisma.$disconnect();
});

test("registerUser creates a user with a verifiable password hash and USER role", async () => {
  const user = await registerUser({
    name: "Test Person",
    username: `tester_${suffix}`,
    email: `tester_${suffix}@example.com`,
    password: "a-strong-password",
  });
  createdIds.push(user.id);

  assert.equal(user.username, `tester_${suffix}`);
  assert.equal(user.accountRole, "USER");

  const row = await prisma.user.findUnique({ where: { id: user.id } });
  assert.equal(await verifyPassword("a-strong-password", row.passwordHash), true);
  assert.equal(await verifyPassword("wrong-password", row.passwordHash), false);
});

test("registerUser normalises email/username to lowercase", async () => {
  const user = await registerUser({
    name: "Mixed Case",
    username: `MixedCase_${suffix}`,
    email: `MixedCase_${suffix}@Example.com`,
    password: "another-strong-one",
  });
  createdIds.push(user.id);
  assert.equal(user.username, `mixedcase_${suffix}`);
  assert.equal(user.email, `mixedcase_${suffix}@example.com`);
});

test("registerUser rejects a duplicate email with 409", async () => {
  const email = `dupe_${suffix}@example.com`;
  const first = await registerUser({
    name: "One",
    username: `one_${suffix}`,
    email,
    password: "password-one",
  });
  createdIds.push(first.id);

  await assert.rejects(
    () => registerUser({ name: "Two", username: `two_${suffix}`, email, password: "password-two" }),
    (error) => error.status === 409
  );
});

test("registerUser rejects a duplicate username with 409", async () => {
  const username = `sameuser_${suffix}`;
  const first = await registerUser({
    name: "One",
    username,
    email: `u1_${suffix}@example.com`,
    password: "password-one",
  });
  createdIds.push(first.id);

  await assert.rejects(
    () =>
      registerUser({
        name: "Two",
        username,
        email: `u2_${suffix}@example.com`,
        password: "password-two",
      }),
    (error) => error.status === 409
  );
});
