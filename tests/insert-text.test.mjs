import { test } from "node:test";
import assert from "node:assert/strict";
import { insertAtCaret } from "../src/lib/insert-text.js";

const later = [];
globalThis.requestAnimationFrame = (run) => later.push(run);
const field = (value, selectionStart, selectionEnd = selectionStart, maxLength = -1) => {
  const calls = [];
  return { value, selectionStart, selectionEnd, maxLength, calls, focus: () => calls.push("focus"), setSelectionRange: (...at) => calls.push(at) };
};

test("an emoji goes in at the caret, or replaces the selection", () => {
  const middle = field("ab", 1);
  assert.equal(insertAtCaret(middle, "🎉"), "a🎉b");
  later.pop()();
  assert.deepEqual(middle.calls, ["focus", [3, 3]]); // caret after the emoji
  assert.equal(insertAtCaret(field("hello", 0, 5), "👋"), "👋");
});

test("an emoji that would not fit leaves the text alone", () => {
  assert.equal(insertAtCaret(field("abc", 3, 3, 4), "🎉"), "abc");
  assert.equal(insertAtCaret(field("abc", 3, 3, 5), "🎉"), "abc🎉");
});
