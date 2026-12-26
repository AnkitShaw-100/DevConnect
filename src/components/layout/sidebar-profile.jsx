"use client";

// Sidebar profile card as a CLIENT island (same reason as NavbarAuth): the
// layout stays static, and this reads /api/me to show the real signed-in user
// and their live follower/post counts. Logged out, it shows a sign-up CTA (no
// fake user) — the viewer is not impersonating anyone.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { fetchMe } from "@/lib/me-client";
import { paths } from "@/lib/paths";

function ProfileCard({ user, followers, posts }) {
  return (
    <Card className="gap-0 py-0 shadow-xs">
      <div className="h-14 overflow-hidden rounded-t-xl bg-muted">
        {user.bannerImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- user-uploaded cover of arbitrary size; next/image adds no real benefit here
          <img src={user.bannerImage} alt="" className="h-full w-full object-cover" />
        ) : null}
      </div>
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

// Logged-out: invite the visitor to join instead of showing a fake profile.
function SignUpCard() {
  return (
    <Card className="gap-0 p-4 shadow-xs">
      <h2 className="text-base font-bold text-foreground">New to DevConnect?</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Sign up to follow developers, join the conversation, and get a feed tuned to you.
      </p>
      <Link
        href="/register"
        className={cn(
          buttonVariants({ variant: "brand", size: "sm" }),
          "mt-3 w-full gap-1.5 rounded-full font-semibold"
        )}
      >
        <UserPlus className="size-4" />
        Create account
      </Link>
      <Link
        href="/login"
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "mt-2 w-full gap-1.5 rounded-full"
        )}
      >
        <LogIn className="size-4" />
        Sign in
      </Link>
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
  return <SignUpCard />;
}

export function SidebarProfile() {
  return (
    <Suspense fallback={<SignUpCard />}>
      <LiveProfile />
    </Suspense>
  );
}
