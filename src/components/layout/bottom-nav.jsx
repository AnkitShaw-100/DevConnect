import { NavItems } from "@/components/layout/nav-items";

// Tab bar fixed to the bottom on phones (below md), so the main sections
// are always one tap away. The left panel takes over from md up.
export function BottomNav() {
  return (
    <nav
      aria-label="Bottom"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-background/80 group-has-[[data-auth-page]]/shell:hidden md:hidden"
    >
      <NavItems
        variant="tab"
        className="mx-auto flex max-w-md items-stretch gap-1 px-2 py-1"
        itemClassName="flex flex-1"
      />
    </nav>
  );
}
