// Discovery (Milestone 11): popular topics, and developers you don't follow yet,
// most-followed first. `user` is null for a logged-out visitor. Server component.
import { Compass } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { SearchBar } from "@/components/layout/search-bar";
import { TopicList } from "@/components/shared/topic-list";
import { DbDeveloperCard } from "./db-developer-card";
import { formatCount } from "@/lib/format";
import { listSuggestedDevelopers } from "@/server/services/users";
import { listPopularTopics } from "@/server/services/topics";

export async function DbExplore({ user }) {
  const [developers, popular] = await Promise.all([
    listSuggestedDevelopers(user, { limit: 24 }),
    listPopularTopics(),
  ]);
  const topics = popular.map(({ name, posts }) => ({
    name,
    posts: `${formatCount(posts)} ${posts === 1 ? "post" : "posts"}`,
  }));

  return (
    <div>
      <PageHeader title="Explore" description="Find topics to read and developers to follow." />
      {/* The right rail holds the search box from lg up. */}
      <div className="border-b border-border px-4 py-3 lg:hidden">
        <SearchBar />
      </div>
      {topics.length > 0 && <TopicList title="Topics" topics={topics} />}
      <h2 className="px-4 pt-4 text-base font-bold text-foreground">Developers to follow</h2>
      {developers.length === 0 ? (
        <EmptyState icon={Compass} title="Nobody new to show" description={user ? "You're following everyone we can suggest right now." : "Nobody has joined yet."} />
      ) : (
        <ul>
          {developers.map((developer) => (
            <li key={developer.username}>
              <DbDeveloperCard developer={developer} signedIn={Boolean(user)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
