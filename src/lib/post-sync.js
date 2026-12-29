"use client";

// Keeps a post's likes, bookmark, votes and comment count the same wherever that
// post is on screen. Next.js keeps the page you came from alive, so without this
// going back from a post's own page would show the numbers from before.
//
// Each value starts from what the server sent. A change made in this browser is
// shared with every copy that was already mounted; copies mounted later came
// with newer server data and use that instead.
import { useCallback, useState, useSyncExternalStore } from "react";

const changes = new Map(); // "postId:field" -> { value, at }
const listeners = new Set();
let clock = 0;

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishChange(key, value) {
  clock += 1;
  changes.set(key, { value, at: clock });
  for (const listener of listeners) listener();
}

// The value a copy mounted at time `mountedAt` should show.
export function currentValue(key, mountedAt, initial) {
  const change = changes.get(key);
  return change && change.at > mountedAt ? change.value : initial;
}

export const now = () => clock;

const nothingYet = () => undefined;

// Like useState, but shared between every copy of the same post.
export function usePostState(postId, field, initial) {
  const key = `${postId}:${field}`;
  const [mountedAt] = useState(now);
  useSyncExternalStore(subscribe, () => changes.get(key), nothingYet);
  const set = useCallback((value) => publishChange(key, value), [key]);
  return [currentValue(key, mountedAt, initial), set];
}
