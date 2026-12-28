import Link from "next/link";
import { Hash } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trendingTechnologies } from "@/data/community";
import { paths } from "@/lib/paths";

// Left-rail shortcuts: each topic opens its search results.
export function TrendingTopics() {
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle className="text-sm font-semibold">Trending technologies</CardTitle>
      </CardHeader>
      <CardContent className="px-2">
        <ul>
          {trendingTechnologies.map((tech) => (
            <li key={tech.name}>
              <Link
                href={`${paths.search}?q=${encodeURIComponent(tech.name)}`}
                prefetch={false}
                className="flex items-center gap-3 rounded-xl px-2 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
                  <Hash className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{tech.name}</span>
                  <span className="block text-xs text-muted-foreground">{tech.posts}</span>
                </span>
                <span className="text-xs font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                  {tech.change}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
