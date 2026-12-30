import { User } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getAvatarLetter } from "@/lib/avatar";
import { cn } from "@/lib/utils";

// Avatar for a user. Shows their uploaded photo (`user.image`) when present,
// otherwise the first letter of their first name on a coloured background.
// The fallback stays mounted, so it shows while the photo loads or if it fails.
// Without a user (logged out) it shows a plain person icon.
// For a custom size, pass a size-* class and leave `size` at "default":
// size="lg" sets data-size, whose size-10 rule outranks a plain size-* class.
export function UserAvatar({ user, size = "default", className }) {
  return (
    <Avatar size={size} className={className}>
      {user?.image ? <AvatarImage src={user.image} alt="" /> : null}
      <AvatarFallback className={cn("font-medium", user?.avatarColor)}>
        {user ? getAvatarLetter(user.name) : <User className="size-1/2" aria-hidden="true" />}
      </AvatarFallback>
    </Avatar>
  );
}
