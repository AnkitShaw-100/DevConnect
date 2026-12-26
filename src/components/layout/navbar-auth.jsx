"use client";

// Navbar auth area as a CLIENT island, so the root layout stays static (reading
// the session in the layout would make every page dynamic and undo the M11
// cutover) — same approach as the notification bell. It reads /api/me after
// mount, on focus, and on each route change:
//   signed out -> "Sign in" + a primary "Sign up" button (no fake account; the
//                 logged-out viewer is not impersonating a user).
//   signed in  -> the real account menu (real name/avatar) with a working
//                 Sign out, and no auth buttons.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn, UserPlus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fetchMe } from "@/lib/me-client";
import { UserMenu } from "@/components/layout/user-menu";

function AuthArea({ me }) {
  const authed = Boolean(me?.authenticated && me.user);
  if (authed) {
    return <UserMenu user={me.user} authenticated />;
  }
  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Icon-only on phones to keep the header narrow (the label is restored
          from sm up); aria-label keeps the name "Sign in" at every width. */}
      <Link
        href="/login"
        aria-label="Sign in"
        className={cn(
          buttonVariants({ variant: "ghost", size: "sm" }),
          "gap-1.5 rounded-full font-medium max-sm:px-2"
        )}
      >
        <LogIn className="size-4" />
        <span className="hidden sm:inline">Sign in</span>
      </Link>
      <Link
        href="/register"
        className={cn(
          buttonVariants({ variant: "brand", size: "sm" }),
          "gap-1.5 rounded-full px-3 font-semibold sm:px-4"
        )}
      >
        <UserPlus className="size-4" />
        Sign up
      </Link>
    </div>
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
