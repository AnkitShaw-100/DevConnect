// Single source of truth for app URLs. No imports, so it is safe to use in
// Client Components without pulling data into the browser bundle.
export const paths = {
  home: "/",
  explore: "/explore",
  bookmarks: "/bookmarks",
  profile: "/profile",
  onboarding: "/onboarding",
  search: "/search",
  topic: (name) => `/topic?name=${encodeURIComponent(name)}`,
  post: (id) => `/posts/${encodeURIComponent(id)}`,
  notifications: "/notifications",
  messages: "/messages",
  conversation: (id) => `/messages/${encodeURIComponent(id)}`,
  developer: (username) => `/developers/${encodeURIComponent(username)}`,
};

// These public routes are statically prerendered for logged-out visitors, but a
// signed-in request is rewritten to a dynamic, DB-backed route at the same URL
// (see src/middleware.js). Next.js can't prefetch a statically-prerendered route
// whose request a rewrite sends to a dynamic route — the prefetch 404s — so nav
// links to these paths must disable prefetch. Single source of truth: the
// middleware reads this map too.
export const sessionRewritePaths = {
  "/": "/home",
  "/explore": "/discover",
  "/bookmarks": "/saved",
};

// A nav link is active on its own URL and on any URL nested under it.
// Home ("/") only matches exactly, or it would match every page.
export function isActivePath(pathname, href) {
  if (!pathname) return false;
  // Signed in, the rewritten route's own path can be reported instead ("/home").
  if (pathname === sessionRewritePaths[href]) return true;
  if (href === paths.home) return pathname === paths.home;
  return pathname === href || pathname.startsWith(`${href}/`);
}
