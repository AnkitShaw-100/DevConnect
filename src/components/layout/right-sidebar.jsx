import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SearchBar } from "@/components/layout/search-bar";
import { SuggestedDevelopers } from "@/components/layout/suggested-developers";
import { TrendingTopics } from "@/components/layout/trending-topics";
import { AppLink } from "@/components/shared/app-link";
import { getSuggestedDevelopers } from "@/lib/developers";
import { paths } from "@/lib/paths";

function SuggestedDevelopersCard() {
  // Only the fields the rows show: this is sent to the browser.
  const samples = getSuggestedDevelopers().map(({ username, name, role, avatarColor }) => ({
    username,
    name,
    role,
    avatarColor,
  }));

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base font-bold">Suggested for you</CardTitle>
        <CardAction>
          <AppLink
            href={paths.explore}
            aria-label="See all developers"
            className="text-xs text-muted-foreground hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
          >
            See all
          </AppLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <SuggestedDevelopers samples={samples} />
      </CardContent>
    </Card>
  );
}

export function RightSidebar() {
  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 bg-background py-2">
        <SearchBar />
      </div>
      <TrendingTopics />
      <SuggestedDevelopersCard />
    </div>
  );
}
