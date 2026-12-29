"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { Bookmark, Compass, Ellipsis, LogOut, Settings, UserRound } from "lucide-react";
import { AppLink } from "@/components/shared/app-link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/shared/user-avatar";
import { paths } from "@/lib/paths";
import { cn } from "@/lib/utils";

// Account menu behind the avatar in the phone top bar, or, as variant "panel",
// behind the name at the foot of the left panel. When `authenticated` is false (the
// logged-out demo) Sign out is shown but disabled; when the viewer is really
// signed in it becomes a working Sign out. Settings has no page yet, so it
// stays disabled in both states.
export function UserMenu({ user, authenticated = false, variant }) {
  const isPanel = variant === "panel";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className={cn(
          "flex items-center gap-3 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring",
          isPanel && "p-1.5 text-left hover:bg-muted xl:w-full xl:p-3"
        )}
      >
        <UserAvatar user={user} className={isPanel ? "size-10" : "size-9"} />
        {isPanel && (
          <>
            <span className="hidden min-w-0 flex-1 xl:block">
              <span className="block truncate text-sm font-bold text-foreground">{user.name}</span>
              <span className="block truncate text-[13px] text-muted-foreground">@{user.username}</span>
            </span>
            <Ellipsis className="hidden size-5 shrink-0 xl:block" aria-hidden="true" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={isPanel ? "start" : "end"} side={isPanel ? "top" : "bottom"} sideOffset={10} className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-3 px-3 py-2.5">
            <UserAvatar user={user} className="size-10" />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold text-foreground">{user.name}</span>
              <span className="block truncate text-sm font-normal">@{user.username}</span>
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem render={<Link href={paths.profile} />}>
          <UserRound />
          My profile
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem render={<AppLink href={paths.bookmarks} />}>
          <Bookmark />
          Bookmarks
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem render={<AppLink href={paths.explore} />}>
          <Compass />
          Explore
        </DropdownMenuLinkItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>
          <Settings />
          Settings
          <span className="ml-auto text-xs font-normal">Coming soon</span>
        </DropdownMenuItem>
        {authenticated ? (
          <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/" })}>
            <LogOut />
            <span className="truncate">Sign out @{user.username}</span>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem disabled>
            <LogOut />
            Sign out
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
