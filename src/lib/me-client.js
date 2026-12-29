// Client-side fetch for /api/me, shared by the app-shell islands (navbar auth,
// session watcher, comments). They refresh on the same events, so concurrent
// callers share one request; once it settles the next refresh fetches fresh, so
// signing in or out never shows a stale answer.
//
// Rejects when there is no answer (offline, a server error), after one more
// try. That is not the same as signed out: callers keep what they already know.
const RETRY_MS = 1500;
let inflight = null;

async function request() {
  const res = await fetch("/api/me", { cache: "no-store" });
  if (!res.ok) throw new Error("Request failed");
  return res.json();
}

export function fetchMe() {
  inflight ??= request()
    .catch(async () => {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      return request();
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
