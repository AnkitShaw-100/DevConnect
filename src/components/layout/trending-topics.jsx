import Image from "next/image";
import Link from "next/link";
import { Hash } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trendingTechnologies } from "@/data/community";
import { paths } from "@/lib/paths";

// Each technology's official full-colour logo (see public/tech/LICENSE.txt).
// Anything not listed falls back to a #.
const logos = {
  "Next.js": "/tech/nextjs.svg",
  Rust: "/tech/rust.svg",
  "Tailwind CSS": "/tech/tailwindcss.svg",
  Kubernetes: "/tech/kubernetes.svg",
  TypeScript: "/tech/typescript.svg",
};

function TopicLogo({ name }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center text-muted-foreground">
      {logos[name] ? (
        <Image src={logos[name]} alt="" width={32} height={32} className="size-8" />
      ) : (
        <Hash className="size-5" aria-hidden="true" />
      )}
    </span>
  );
}

// Right-rail shortcuts: each topic opens its posts.
export function TrendingTopics() {
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle className="text-base font-bold">Trending technologies</CardTitle>
      </CardHeader>
      <CardContent className="px-2">
        <ul>
          {trendingTechnologies.map((tech) => (
            <li key={tech.name}>
              <Link
                href={paths.topic(tech.name)}
                prefetch={false}
                className="flex items-center gap-3 rounded-xl px-2 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <TopicLogo name={tech.name} />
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
