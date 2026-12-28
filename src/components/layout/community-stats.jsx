import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { communityStats } from "@/data/community";

export function CommunityStats() {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-sm font-semibold">Community</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-3">
          {communityStats.map((stat) => (
            <div
              key={stat.label}
              className="flex min-w-0 flex-col-reverse justify-end rounded-xl bg-muted/50 px-2.5 py-2.5"
            >
              <dt className="truncate text-[11px] text-muted-foreground">{stat.label}</dt>
              <dd className="text-lg font-semibold text-foreground tabular-nums">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
