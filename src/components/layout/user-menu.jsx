"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { Bookmark, Compass, LogOut, Settings, UserRound } from "lucide-react";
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

// Account menu behind the navbar avatar. When `authenticated` is false (the
// logged-out demo) Sign out is shown but disabled; when the viewer is really
// signed in it becomes a working Sign out. Settings has no page yet, so it
// stays disabled in both states.
export function UserMenu({ user, authenticated = false }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex items-center gap-2.5 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <UserAvatar user={user} className="size-9" />
        <span className="hidden max-w-36 truncate pr-2 text-sm font-medium text-muted-foreground xl:block">
          {user.name}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1.5">
            <span className="block text-sm font-medium text-foreground">{user.name}</span>
            <span className="block text-xs font-normal">@{user.username}</span>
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
        </DropdownMenuItem>
        {authenticated ? (
          <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/" })}>
            <LogOut />
            Sign out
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
