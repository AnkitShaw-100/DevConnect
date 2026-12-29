import { Logo } from "@/components/layout/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NavbarAuth } from "@/components/layout/navbar-auth";
import { NotificationBell } from "@/components/notifications/notification-bell";

// Slim top bar for phones: menu, logo, bell, account. From md up the left panel
// takes over.
export function MobileBar() {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-border bg-background/90 px-4 backdrop-blur group-has-[[data-auth-page]]/shell:hidden md:hidden">
      <MobileNav />
      <Logo />
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <NotificationBell />
        <NavbarAuth />
      </div>
    </header>
  );
}
