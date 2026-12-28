"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { AppLink } from "@/components/shared/app-link";
import { cn } from "@/lib/utils";
import { isActivePath } from "@/lib/paths";

// "sidebar": icon + label in a row (mobile menu).
// "navbar": icon only; the current page grows into a labelled pill (NavLabel).
// "tab": icon over a small label (mobile bottom bar).
const variants = {
  sidebar: {
    base: "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
    active: "bg-brand-soft text-brand-soft-foreground",
    inactive: "text-muted-foreground hover:bg-muted hover:text-foreground",
  },
  navbar: {
    base: "group/nav relative flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-full px-2.5 text-sm font-medium",
    active: "bg-brand-soft text-brand-soft-foreground lg:px-4",
    inactive: "text-muted-foreground hover:bg-muted hover:text-foreground",
  },
  tab: {
    base: "flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium",
    active: "text-brand-soft-foreground",
    inactive: "text-muted-foreground hover:text-foreground",
  },
};

// Label inside a "navbar" link: always there for screen readers, visible only
// on the current page (and only where the bar has room).
export function NavLabel({ children }) {
  return <span className="sr-only lg:group-aria-[current=page]/nav:not-sr-only">{children}</span>;
}

function NavLinkView({ href, active, variant = "sidebar", className, children, ...props }) {
  const styles = variants[variant];
  // AppLink disables prefetch for the session-rewritten routes (a static route
  // rewritten to a dynamic one 404s on prefetch); every other link prefetches
  // normally.
  return (
    <AppLink
      href={href}
      {...props}
      aria-current={active ? "page" : undefined}
      className={cn(
        styles.base,
        "transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring",
        active ? styles.active : styles.inactive,
        className
      )}
    >
      {children}
    </AppLink>
  );
}

function ActiveNavLink(props) {
  const pathname = usePathname();
  return <NavLinkView {...props} active={isActivePath(pathname, props.href)} />;
}

/**
 * Navigation link with an active state.
 *
 * With Cache Components, usePathname() suspends while prerendering a URL
 * whose dynamic params weren't known at build time (e.g. an unknown
 * /developers/... URL). The Suspense fallback renders the same link without
 * the highlight, so the rest of the layout can still be prerendered.
 */
export function NavLink(props) {
  return (
    <Suspense fallback={<NavLinkView {...props} active={false} />}>
      <ActiveNavLink {...props} />
    </Suspense>
  );
}
