import { ComposeButton } from "@/components/layout/compose-button";
import { Logo } from "@/components/layout/logo";
import { NavItems } from "@/components/layout/nav-items";
import { NavbarAuth } from "@/components/layout/navbar-auth";

// Left column from md up, and the site's header there: logo, sections, the Post
// button, and the account at the bottom. Icons only below xl.
export function SidePanel() {
  return (
    <header className="hidden md:block md:group-has-[[data-auth-page]]/shell:hidden">
      <div className="sticky top-0 flex h-dvh flex-col items-center gap-2 overflow-y-auto px-2 py-3 xl:items-stretch xl:pr-6">
        <Logo />
        <nav aria-label="Primary" className="mt-1">
          <NavItems variant="panel" className="space-y-1" />
        </nav>
        <ComposeButton />
        <div className="mt-auto pt-3">
          {/* Client island, so the layout stays static (M11). */}
          <NavbarAuth variant="panel" />
        </div>
      </div>
    </header>
  );
}
