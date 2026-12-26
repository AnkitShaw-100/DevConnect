"use client";

// Navbar auth area as a CLIENT island, so the root layout stays static (reading
// the session in the layout would make every page dynamic and undo the M11
// cutover) — same approach as the notification bell. It reads /api/me after
// mount, on focus, and on each route change:
//   signed out -> a "Sign in" link + the demo account menu (unchanged)
//   signed in  -> the real account menu (real name/avatar) with a working
//                 Sign out, and no "Sign in" link.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fetchMe } from "@/lib/me-client";
import { UserMenu } from "@/components/layout/user-menu";
import { currentUser } from "@/data/current-user";

function AuthArea({ me }) {
  const authed = Boolean(me?.authenticated && me.user);
  return (
    <>
      {!authed && (
        <Link
          href="/login"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "hidden rounded-full sm:inline-flex"
          )}
        >
          Sign in
        </Link>
      )}
      <UserMenu user={authed ? me.user : currentUser} authenticated={authed} />
    </>
  );
}

function LiveAuth() {
  // null until the first fetch resolves -> render the logged-out demo (matches
  // the static SSR output, so public pages don't flicker or break e2e).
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

  return <AuthArea me={me} />;
}

export function NavbarAuth() {
  // usePathname() can suspend during prerender (same reason the bell/NavLink
  // wrap it); the fallback is the logged-out view.
  return (
    <Suspense fallback={<AuthArea me={null} />}>
      <LiveAuth />
    </Suspense>
  );
}
