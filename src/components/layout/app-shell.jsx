import { BottomNav } from "@/components/layout/bottom-nav";
import { FocusMode } from "@/components/layout/focus-mode";
import { MobileBar } from "@/components/layout/mobile-bar";
import { RightSidebar } from "@/components/layout/right-sidebar";
import { SidePanel } from "@/components/layout/side-panel";
import { MAIN_CONTENT_ID } from "@/lib/a11y";

// Three columns split by thin lines: navigation, the page, and the right rail
// (lg+). The navigation is icons only until xl. Phones get a slim top bar and a
// bottom tab bar instead. Everything inside <main> is drawn flat (see Card).
export function AppShell({ children }) {
  return (
    <div className="group/shell flex min-h-full flex-1 flex-col">
      {/* First stop for keyboard users: jump past the navigation. */}
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:outline-none focus:ring-3 focus:ring-ring"
      >
        Skip to main content
      </a>
      <MobileBar />
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 md:grid-cols-[72px_minmax(0,1fr)] lg:grid-cols-[72px_minmax(0,1fr)_320px] xl:grid-cols-[260px_minmax(0,1fr)_350px]">
        <FocusMode />
        <SidePanel />
        {/* tabIndex -1: the skip link and focus recovery can move focus here.
            pb-20 on phones keeps the last content clear of the tab bar. */}
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className="min-w-0 scroll-mt-14 border-border pb-20 outline-none md:border-x md:pb-0 lg:group-has-[[data-focus-mode]]/shell:col-span-2 group-has-[[data-auth-page]]/shell:col-span-full group-has-[[data-auth-page]]/shell:border-0 group-has-[[data-auth-page]]/shell:pb-0"
        >
          {children}
        </main>
        <aside
          className="hidden px-6 pb-6 lg:block lg:group-has-[[data-focus-mode]]/shell:hidden lg:group-has-[[data-auth-page]]/shell:hidden"
          aria-label="Community highlights"
        >
          <RightSidebar />
        </aside>
      </div>
      <BottomNav />
    </div>
  );
}
