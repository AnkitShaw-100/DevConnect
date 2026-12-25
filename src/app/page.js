import { HomePage } from "@/components/pages/home-page";
import { JsonLd } from "@/components/shared/json-ld";
import { absoluteUrl, siteName, siteDescription } from "@/lib/site";

// Public demo home — statically prerendered (instant first paint, no per-request
// server render). Signed-in users are transparently rewritten to the dynamic
// /home route by middleware (see src/middleware.js), so this renders for
// logged-out visitors only. The dummy demo data retires at deploy/cleanup.
export default function Page() {
  // WebSite structured data (Milestone 13) with a SearchAction, so search
  // engines can offer a sitelinks search box into /search. Static data — the
  // page stays prerendered.
  const websiteLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    description: siteDescription,
    url: absoluteUrl("/"),
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: absoluteUrl("/search?q={query}") },
      "query-input": "required name=query",
    },
  };

  return (
    <>
      <JsonLd data={websiteLd} />
      <HomePage />
    </>
  );
}
