import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

// Security response headers (Milestone 14), sent on every route.
//
// CSP note: script-src/style-src keep 'unsafe-inline'. Next's App Router (with
// PPR/cacheComponents) injects inline bootstrap scripts and the framework
// inlines some styles; a strict nonce-based CSP would need the nonce threaded
// through middleware and can break PPR's static shells. We ship a pragmatic
// policy that still locks down object/base/frame/form vectors, and leave
// nonce-based script-src as a future hardening step (documented in the
// milestone doc). img-src allows data:/blob: for local image previews.
//
// React's development build uses eval() for debugging, so `next dev` alone also
// allows 'unsafe-eval'. Builds and the live site never do.
const csp = (isDev) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = (isDev) => [
  { key: "Content-Security-Policy", value: csp(isDev) },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Ignored over plain http (dev), enforced once served over https (prod).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

/** @returns {import('next').NextConfig} */
const nextConfig = (phase) => ({
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The Postgres driver and Prisma's pg adapter are Node-native: don't bundle
  // them into Server Components, require() them at runtime instead.
  serverExternalPackages: ["@prisma/adapter-pg", "pg"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(phase === PHASE_DEVELOPMENT_SERVER) }];
  },
});

export default nextConfig;
