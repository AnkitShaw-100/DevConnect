import { CommunityStats } from "@/components/layout/community-stats";
import { TrendingTopics } from "@/components/layout/trending-topics";

export function Sidebar() {
  return (
    <div className="space-y-6">
      <TrendingTopics />
      <CommunityStats />
    </div>
  );
}
