// Client-side fetch for /api/community, shared by the two right-rail cards so
// they make one request, and reused for a minute while moving between pages.
const FRESH_MS = 60_000;
let latest = null; // { at, request }

export function fetchCommunity() {
  if (!latest || Date.now() - latest.at > FRESH_MS) {
    const request = fetch("/api/community").then((res) =>
      res.ok ? res.json() : Promise.reject(new Error("Request failed"))
    );
    const entry = { at: Date.now(), request };
    latest = entry;
    // A failure isn't kept: the next caller tries again.
    request.catch(() => latest === entry && (latest = null));
  }
  return latest.request;
}
