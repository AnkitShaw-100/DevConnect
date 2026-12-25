// Public site identity for SEO / metadata (Milestone 13). No imports, so this
// is safe to use anywhere (server or client). The canonical origin comes from
// NEXT_PUBLIC_SITE_URL in production and falls back to localhost for dev/build,
// so `metadataBase` always resolves relative URLs to absolute ones.
export const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "http://localhost:3000";

export const siteName = "DevConnect";

export const siteDescription =
  "A community for developers to share what they build and learn.";

// Absolute URL for a path, using the configured origin (for sitemap/JSON-LD,
// where an absolute URL is required and metadataBase doesn't apply).
export function absoluteUrl(path = "/") {
  return new URL(path, siteUrl).toString();
}
