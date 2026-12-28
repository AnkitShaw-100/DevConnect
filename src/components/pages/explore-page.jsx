import { Flame } from "lucide-react";
import { DeveloperCard } from "@/components/developers/developer-card";
import { PostCard } from "@/components/feed/post-card";
import { PageHeader } from "@/components/shared/page-header";
import { SearchBar } from "@/components/layout/search-bar";
import { TopicList } from "@/components/shared/topic-list";
import { trendingTechnologies } from "@/data/community";
import { getOtherDevelopers, getPopularPosts } from "@/lib/developers";

export function ExplorePage() {
  const developers = getOtherDevelopers();
  const popularPosts = getPopularPosts();

  return (
    <div>
      <PageHeader
        title="Explore"
        description="Discover developers, technologies and the conversations people are having."
      />

      {/* The right rail holds the search box from lg up. */}
      <div className="border-b border-border px-4 py-3 lg:hidden">
        <SearchBar />
      </div>
      <TopicList title="Trending topics" topics={trendingTechnologies} />

      <section aria-labelledby="explore-developers">
        <h2 id="explore-developers" className="px-4 pt-4 text-base font-bold text-foreground">
          Developers to follow
        </h2>
        <ul>
          {developers.map((developer) => (
            <li key={developer.username}>
              <DeveloperCard developer={developer} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="explore-popular">
        <h2
          id="explore-popular"
          className="flex items-center gap-2 border-b border-border px-4 pt-4 pb-3 text-base font-bold text-foreground"
        >
          <Flame className="size-4 text-orange-500" aria-hidden="true" />
          Popular this week
        </h2>
        <div>
          {popularPosts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      </section>
    </div>
  );
}
