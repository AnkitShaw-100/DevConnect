"use client";

// Rows of the right-rail "Suggested for you" card: signed in, people the viewer
// doesn't follow yet; logged out, the most followed people. A client island, so
// the layout stays static.
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { FollowButton } from "@/components/layout/follow-button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useViewerAuth } from "@/components/providers/interactions-provider";
import { fetchCommunity } from "@/lib/community-client";
import { paths } from "@/lib/paths";

function DeveloperRows({ developers }) {
  return (
    <ul className="space-y-4">
      {developers.map((dev) => (
        <li key={dev.username} className="flex items-center gap-3">
          <UserAvatar user={dev} size="lg" />
          <div className="min-w-0 flex-1">
            <Link
              href={paths.developer(dev.username)}
              className="block truncate font-medium text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {dev.name}
            </Link>
            <p className="truncate text-xs text-muted-foreground">{dev.role}</p>
          </div>
          <FollowButton username={dev.username} name={dev.name} />
        </li>
      ))}
    </ul>
  );
}

function RowsSkeleton() {
  return (
    <div role="status" aria-label="Loading suggestions" className="space-y-4">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

const fetchForViewer = () =>
  fetch("/api/users/suggested", { cache: "no-store" }).then((res) =>
    res.ok ? res.json() : Promise.reject(new Error("Request failed"))
  );

function Suggestions({ authenticated }) {
  const [people, setPeople] = useState(null); // null = not loaded yet
  const [failed, setFailed] = useState(false);
  const pathname = usePathname();

  // Re-read on navigation, so people followed elsewhere drop off the list.
  useEffect(() => {
    let active = true;
    (authenticated ? fetchForViewer() : fetchCommunity())
      .then((data) => {
        if (!active) return;
        setPeople(data.users ?? []);
        setFailed(false);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [authenticated, pathname]);

  if (people === null) {
    return failed ? (
      <p className="text-xs text-muted-foreground">Couldn&apos;t load suggestions.</p>
    ) : (
      <RowsSkeleton />
    );
  }
  if (people.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        {authenticated ? "You're following everyone we can suggest." : "Nobody has joined yet."}
      </p>
    );
  }
  return <DeveloperRows developers={people} />;
}

export function SuggestedDevelopers() {
  const { authenticated } = useViewerAuth(); // null until it is known
  if (authenticated === null) return <RowsSkeleton />;
  // usePathname() can suspend during prerender (same reason the bell wraps it).
  // The key starts over on signing in or out: the two lists are different.
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <Suggestions key={String(authenticated)} authenticated={authenticated} />
    </Suspense>
  );
}
