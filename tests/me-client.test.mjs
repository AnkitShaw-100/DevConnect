import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fetchMe } from "../src/lib/me-client.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const answers = (...list) => {
  let calls = 0;
  globalThis.fetch = async () => list[Math.min(calls++, list.length - 1)]();
  return () => calls;
};
const failed = () => new Response("{}", { status: 500 });
const signedIn = () => Response.json({ authenticated: true, user: { username: "ann" } });

test("callers at the same moment share one request", async () => {
  const calls = answers(signedIn);
  const [a, b] = await Promise.all([fetchMe(), fetchMe()]);
  assert.equal(a, b);
  assert.equal(calls(), 1);
});

test("one failed answer is retried", async () => {
  const calls = answers(failed, signedIn);
  assert.equal((await fetchMe()).authenticated, true);
  assert.equal(calls(), 2);
});

test("a server that keeps failing is never reported as signed out", async () => {
  answers(failed);
  await assert.rejects(fetchMe());
  answers(signedIn); // and the next refresh starts afresh
  assert.equal((await fetchMe()).authenticated, true);
});
