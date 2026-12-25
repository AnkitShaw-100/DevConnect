// Session-aware routing (Milestone 11).
//
// The public pages at /, /explore and /bookmarks are statically prerendered
// demo content: instant first paint, zero per-request server work, and the
// logged-out e2e suite depends on them. Signed-in users instead get the live,
// DB-backed experience — but at the SAME URLs, so the navbar and active-link
// highlighting keep working. This middleware rewrites those paths to the
// dynamic /home, /discover and /saved routes when (and only when) a valid
// session is present. Logged-out requests pass straight through to the static
// pages.
//
// It uses the edge-safe auth config (no Prisma, JWT only), so it runs on the
// edge runtime and only decodes the session cookie — no database round-trip.
// A stale or invalid cookie is harmless: the DB routes re-check the session and
// redirect to /login when it doesn't resolve to a real user.
import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "./auth.config.js";
import { sessionRewritePaths } from "./lib/paths.js";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const target = sessionRewritePaths[req.nextUrl.pathname];
  if (!target || !req.auth?.user) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = target;
  return NextResponse.rewrite(url);
});

export const config = {
  // Only the three cutover routes. Everything else is untouched.
  matcher: ["/", "/explore", "/bookmarks"],
};
