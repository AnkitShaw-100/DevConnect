// The signed-in home feed page content (Milestone 11). Server component: loads
// the first personalized page, then hands off to the client feed for composing,
// interactions and pagination.
import { PageHeader } from "@/components/shared/page-header";
import { DbFeedClient } from "./db-feed-client";
import { listPersonalizedFeed } from "@/server/services/feed";

export async function DbHome({ user }) {
  const { posts, nextOffset } = await listPersonalizedFeed(user, { offset: 0 });
  const viewer = {
    username: user.username,
    name: user.name,
    role: user.role,
    avatarColor: user.avatarColor,
    image: user.image ?? null,
  };
  const firstName = user.name.split(" ")[0];

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="A feed tuned to the people you follow and the topics you picked."
      />
      <DbFeedClient viewer={viewer} initialPosts={posts} initialNextOffset={nextOffset} />
    </div>
  );
}
