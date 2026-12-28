import { Logo } from "@/components/layout/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NavLabel, NavLink } from "@/components/layout/nav-link";
import { SearchBar } from "@/components/layout/search-bar";
import { NavbarAuth } from "@/components/layout/navbar-auth";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { MessagesIndicator } from "@/components/chat/messages-indicator";
import { navbarNav } from "@/data/navigation";

// Top bar: logo and search on the left, icon navigation in the middle, account
// on the right. Phones keep only the menu, logo, bell and account; the other
// sections are in the bottom tab bar.
export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-backdrop-filter:bg-card/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-6 md:gap-4 lg:gap-6">
        <div className="flex items-center gap-2">
          <MobileNav />
          <Logo />
        </div>

        <SearchBar className="hidden min-w-0 max-w-xs flex-1 md:block" />

        <div className="ml-auto flex items-center gap-1 md:mx-auto lg:gap-2">
          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex lg:gap-2">
            {navbarNav.map(({ label, href, icon: Icon }) => (
              <NavLink key={href} href={href} variant="navbar" title={label}>
                <Icon className="size-5" aria-hidden="true" />
                <NavLabel>{label}</NavLabel>
              </NavLink>
            ))}
            <MessagesIndicator />
          </nav>
          {/* Outside the nav so phones, which hide it, still get the bell. */}
          <NotificationBell />
        </div>

        {/* Session-aware auth area (client island): "Sign in" when logged out,
            the real account menu + Sign out when signed in. Kept an island so
            the layout stays static (M11). */}
        <NavbarAuth />
      </div>
    </header>
  );
}
