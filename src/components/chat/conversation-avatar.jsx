import { Users } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";

// The other person's photo for a 1:1 chat, or a group icon.
export function ConversationAvatar({ conversation, className }) {
  const [other] = conversation.others;
  if (other && !conversation.isGroup) {
    return <UserAvatar user={other} className={cn("shrink-0", className)} />;
  }
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground",
        className
      )}
    >
      <Users className="size-5" aria-hidden="true" />
    </span>
  );
}
