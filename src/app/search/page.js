import { connection } from "next/server";
import { SearchX } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { DbDeveloperCard } from "@/components/feed/db/db-developer-card";
import { SearchBar } from "@/components/layout/search-bar";
import { getOptionalUser } from "@/server/current-user";
import { search } from "@/server/services/search";
import { siteName, siteDescription } from "@/lib/site";

// ?q= may be missing or repeated in a hand-edited URL.
async function searchQuery(searchParams) {
  const { q } = await searchParams;
  return String([q].flat()[0] ?? "").trim();
}

// Dynamic title from the query. Result pages are thin / effectively infinite, so
// they're marked noindex (the canonical bare /search is what crawlers keep).
export async function generateMetadata({ searchParams }) {
  const query = await searchQuery(searchParams);
  return {
    title: query ? `Results for “${query}”` : "Search",
    description: query
      ? `Developers matching “${query}” on ${siteName}.`
      : siteDescription,
    robots: { index: false, follow: true },
    alternates: { canonical: "/search" },
  };
}

// People search results (Milestone 11). A public read — works signed-out too; the
// follow button only shows when signed in. Query comes from ?q=.
export default async function Page({ searchParams }) {
  await connection();
  const q = await searchQuery(searchParams);
  const user = await getOptionalUser();
  const { query, developers } = await search(user, q);

  const nothing = query && developers.length === 0;

  return (
    <div>
      <PageHeader
        title={query ? `Results for “${query}”` : "Search"}
        description={query ? `${developers.length} ${developers.length === 1 ? "person" : "people"}` : "Find people by name or @username."}
      />

      {/* The right rail holds the search box from lg up. */}
      <div className="border-b border-border px-4 py-3 lg:hidden">
        <SearchBar />
      </div>

      {!query && (
        <EmptyState icon={SearchX} title="Type to search" description="Try a name or a @username. For topics, see Explore." />
      )}

      {nothing && (
        <EmptyState icon={SearchX} title="No people found" description={`Nobody matched “${query}”. Looking for a topic? Try Explore.`} />
      )}

      {developers.length > 0 && (
        <ul>
          {developers.map((developer) => (
            <li key={developer.username}>
              <DbDeveloperCard developer={developer} showFollow={Boolean(user)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
