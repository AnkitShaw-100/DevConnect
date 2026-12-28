import { Bookmark, Compass, House, MessageCircleMore, UserRound } from "lucide-react";
import { paths } from "../lib/paths.js";

// App navigation for phones: the bottom tab bar and the slide-out menu.
export const primaryNav = [
  { label: "Home", href: paths.home, icon: House },
  { label: "Explore", href: paths.explore, icon: Compass },
  { label: "Bookmarks", href: paths.bookmarks, icon: Bookmark },
  { label: "Messages", href: paths.messages, icon: MessageCircleMore },
  { label: "My Profile", href: paths.profile, icon: UserRound },
];

// Icon links in the desktop navbar. Messages and Notifications sit beside them
// as their own islands (they carry unread badges); My Profile is
// in the account menu.
export const navbarNav = primaryNav.filter(({ href }) =>
  [paths.home, paths.explore, paths.bookmarks].includes(href)
);
