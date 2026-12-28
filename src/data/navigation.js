import { Bell, Bookmark, Compass, House, MessageCircleMore, UserRound } from "lucide-react";
import { paths } from "../lib/paths.js";

// The app's sections: the left panel (tablet/desktop) and the slide-out menu
// (phones). `unread` names the live count shown on the item.
export const primaryNav = [
  { label: "Home", href: paths.home, icon: House },
  { label: "Explore", href: paths.explore, icon: Compass },
  { label: "Bookmarks", href: paths.bookmarks, icon: Bookmark },
  { label: "Messages", href: paths.messages, icon: MessageCircleMore, unread: "messages" },
  { label: "Notifications", href: paths.notifications, icon: Bell, unread: "notifications" },
  { label: "My Profile", href: paths.profile, icon: UserRound },
];

// Bottom tab bar on phones: five tabs fit, and the bell is in the top bar.
export const tabNav = primaryNav.filter(({ href }) => href !== paths.notifications);
