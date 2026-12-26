import { NavLink } from "@/components/layout/nav-link";
import { SidebarProfile } from "@/components/layout/sidebar-profile";
import { primaryNav } from "@/data/navigation";

export function Sidebar() {
  return (
    <div className="space-y-4">
      <SidebarProfile />
      <nav aria-label="Primary">
        <ul className="space-y-1">
          {primaryNav.map(({ label, href, icon: Icon }) => (
            <li key={href}>
              <NavLink href={href}>
                <Icon className="size-[18px]" aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
