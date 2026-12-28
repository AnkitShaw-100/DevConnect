import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDay, formatTime, formatTimeAgo } from "../src/lib/format.js";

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

test("formatDay and formatTime use the reader's own day and clock", () => {
  // Built from local parts, so this holds in any time zone.
  const today = new Date(2026, 11, 28, 9, 0);
  assert.equal(formatDay(new Date(2026, 11, 28, 0, 1), today), "Today");
  assert.equal(formatDay(new Date(2026, 11, 27, 23, 59), today), "Yesterday");
  assert.equal(formatDay(new Date(2026, 11, 26, 12, 0), today), "Dec 26, 2026");
  assert.equal(formatDay(new Date(2026, 11, 31, 12, 0), new Date(2027, 0, 1, 9, 0)), "Yesterday");
  assert.equal(formatTime(new Date(2026, 11, 28, 15, 5)).replace(/\s/g, " "), "3:05 PM");
  assert.equal(formatDay("not a date"), "");
  assert.equal(formatTime("not a date"), "");
});
