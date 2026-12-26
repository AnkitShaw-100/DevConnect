"use client";

// Sidebar profile card as a CLIENT island (same reason as NavbarAuth): the
// layout stays static, and this reads /api/me to show the real signed-in user
// and their live follower/post counts. Logged out, it falls back to the demo
// card (unchanged), so public pages and their e2e stay intact.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/shared/user-avatar";
import { fetchMe } from "@/lib/me-client";
import { currentUser } from "@/data/current-user";
import { paths } from "@/lib/paths";

// Demo values shown when logged out (match the original static card).
const DEMO = { user: currentUser, followers: "1,204", posts: "86" };

function ProfileCard({ user, followers, posts }) {
  return (
    <Card className="gap-0 py-0 shadow-xs">
      <div className="h-14 bg-muted" />
      <div className="-mt-7 flex flex-col items-center px-4 pb-4 text-center">
        <UserAvatar
          user={user}
          className="size-14 ring-4 ring-card [&_[data-slot=avatar-fallback]]:text-base"
        />
        <Link
          href={paths.profile}
          className="mt-2 font-semibold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {user.name}
        </Link>
        <p className="text-xs text-muted-foreground">{user.role}</p>
      </div>
      <dl className="grid grid-cols-2 border-t border-border text-center">
        <div className="py-3">
          <dt className="text-xs text-muted-foreground">Followers</dt>
          <dd data-shell-stat="followers" className="text-sm font-semibold text-foreground">
            {followers}
          </dd>
        </div>
        <div className="border-l border-border py-3">
          <dt className="text-xs text-muted-foreground">Posts</dt>
          <dd data-shell-stat="posts" className="text-sm font-semibold text-foreground">
            {posts}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

function LiveProfile() {
  const [me, setMe] = useState(null);
  const pathname = usePathname();

  const refresh = useCallback(() => {
    fetchMe()
      .then((data) => setMe(data ?? { authenticated: false }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh, pathname]);

  if (me?.authenticated && me.user) {
    return (
      <ProfileCard
        user={me.user}
        followers={Number(me.stats?.followers ?? 0).toLocaleString()}
        posts={Number(me.stats?.posts ?? 0).toLocaleString()}
      />
    );
  }
  return <ProfileCard {...DEMO} />;
}

export function SidebarProfile() {
  return (
    <Suspense fallback={<ProfileCard {...DEMO} />}>
      <LiveProfile />
    </Suspense>
  );
}
