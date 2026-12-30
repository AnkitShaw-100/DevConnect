"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Hash } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchCommunity } from "@/lib/community-client";
import { formatCount } from "@/lib/format";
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

// Right-rail shortcuts to the topics with the most posts; each opens its posts.
// A client island, so the layout stays static.
export function TrendingTopics() {
  const [topics, setTopics] = useState(null); // null = not loaded yet
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCommunity()
      .then((data) => active && setTopics(data.topics ?? []))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, []);

  // Nothing worth a card: no post has a topic yet, or they couldn't be read.
  if (failed || topics?.length === 0) return null;

  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle className="text-base font-bold">Trending technologies</CardTitle>
      </CardHeader>
      <CardContent className="px-2">
        {topics === null ? (
          <div role="status" aria-label="Loading topics" className="space-y-3 px-2 py-2">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          <ul>
            {topics.map(({ name, posts }) => (
              <li key={name}>
                <Link
                  href={paths.topic(name)}
                  prefetch={false}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <TopicLogo name={name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-foreground">{name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatCount(posts)} {posts === 1 ? "post" : "posts"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
