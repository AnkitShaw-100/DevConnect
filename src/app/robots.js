import { absoluteUrl } from "@/lib/site";

// /robots.txt (Milestone 13). Public pages are crawlable; the API and the
// signed-in / thin routes are disallowed (they need a session or are noindex),
// and the sitemap is advertised.
export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/onboarding",
          "/profile",
          "/home",
          "/discover",
          "/saved",
          "/notifications",
          "/search",
          "/topic",
        ],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
