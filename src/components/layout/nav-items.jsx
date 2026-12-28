"use client";

import { NavLink } from "@/components/layout/nav-link";
import { CountBadge } from "@/components/layout/count-badge";
import { UnreadCount } from "@/components/layout/unread-count";
import { primaryNav, tabNav } from "@/data/navigation";
import { cn } from "@/lib/utils";

function NavItem({ item, variant, count = 0, onNavigate }) {
  const { label, href, icon: Icon } = item;
  const isPanel = variant === "panel";
  const onIcon = isPanel || variant === "tab"; // where the count goes
  return (
    <NavLink
      href={href}
      variant={variant}
      onClick={onNavigate}
      title={isPanel ? label : undefined}
      aria-label={count > 0 ? `${label}, ${count} unread` : undefined}
    >
      <span className="relative">
        <Icon className={cn("size-5", variant === "tab" && "size-[22px]", isPanel && "size-6")} aria-hidden="true" />
        {onIcon && <CountBadge count={count} className="absolute -top-1.5 left-3 ring-2 ring-background" />}
      </span>
      <span className={cn(isPanel && "sr-only xl:not-sr-only")}>{label}</span>
      {!onIcon && <CountBadge count={count} className="ml-auto" />}
    </NavLink>
  );
}

// The app's sections as a list of links. See NavLink for the variants.
export function NavItems({ variant = "sidebar", className, itemClassName, onNavigate }) {
  const items = variant === "tab" ? tabNav : primaryNav;
  return (
    <ul className={className}>
      {items.map((item) => (
        <li key={item.href} className={itemClassName}>
          {item.unread ? (
            <UnreadCount kind={item.unread}>
              {(count) => <NavItem item={item} variant={variant} count={count} onNavigate={onNavigate} />}
            </UnreadCount>
          ) : (
            <NavItem item={item} variant={variant} onNavigate={onNavigate} />
          )}
        </li>
      ))}
    </ul>
  );
}
