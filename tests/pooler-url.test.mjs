import { test } from "node:test";
import assert from "node:assert/strict";
import { runtimeDatabaseUrl } from "../src/lib/pooler-url.js";
import { attempt } from "../src/lib/attempt.js";

test("the app uses Supabase's shared pooler port, keeping everything else", () => {
  const host = "postgresql://postgres.ref:p%4055:5432x@aws-1-eu-central-1.pooler.supabase.com";
  assert.equal(runtimeDatabaseUrl(`${host}:5432/postgres?a=1`), `${host}:6543/postgres?a=1`);
  assert.equal(runtimeDatabaseUrl(`${host}:5432`), `${host}:6543`);
  assert.equal(runtimeDatabaseUrl(`${host}:6543/postgres`), `${host}:6543/postgres`);
});

test("other databases are left alone", () => {
  for (const url of [
    "postgresql://devconnect:devconnect@localhost:5432/devconnect?schema=public",
    "postgresql://postgres:x@db.ref.supabase.co:5432/postgres",
  ]) {
    assert.equal(runtimeDatabaseUrl(url), url);
  }
});

test("attempt passes results through and turns a lost request into a refusal", async () => {
  const refused = { ok: false, error: { message: "No" } };
  assert.equal(await attempt(Promise.resolve(refused)), refused);
  const lost = await attempt(Promise.reject(new TypeError("fetch failed: 10.0.0.1")));
  assert.equal(lost.ok, false);
  assert.match(lost.error.message, /try again/);
  assert.doesNotMatch(lost.error.message, /10\.0\.0\.1/);
});
