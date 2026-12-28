import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTimeAgo } from "../src/lib/format.js";

const now = Date.parse("2026-12-28T12:00:00Z");
const ago = (ms) => formatTimeAgo(new Date(now - ms).toISOString(), now);
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

test("formatTimeAgo picks the largest fitting unit", () => {
  assert.equal(ago(30_000), "now");
  assert.equal(ago(5 * MIN), "5m");
  assert.equal(ago(59 * MIN), "59m");
  assert.equal(ago(HOUR), "1h");
  assert.equal(ago(23 * HOUR), "23h");
  assert.equal(ago(DAY), "1d");
  assert.equal(ago(6 * DAY), "6d");
});

test("formatTimeAgo falls back to the date after a week, and handles odd input", () => {
  assert.equal(ago(7 * DAY), "Dec 21, 2026");
  assert.equal(ago(-5 * MIN), "now"); // clock skew: never a negative age
  assert.equal(formatTimeAgo("not a date", now), "");
});
