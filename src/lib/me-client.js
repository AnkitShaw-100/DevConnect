// Client-side fetch for /api/me, shared by the two app-shell islands (navbar
// auth + sidebar profile). They mount together and refresh on the same events,
// so they'd otherwise each hit /api/me (2 DB count queries apiece) in the same
// tick. This de-dupes only the IN-FLIGHT request: concurrent callers share one
// fetch, but once it settles the next refresh fetches fresh — so the login /
// logout transition is never served a stale cached result.
let inflight = null;

export function fetchMe() {
  if (inflight) return inflight;
  inflight = fetch("/api/me", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : { authenticated: false }))
    .catch(() => ({ authenticated: false }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
