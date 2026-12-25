"use client";

// "Mark all as read" (Milestone 12). Calls the server action, then refreshes so
// the list restyles and the bell count (re-fetched on navigation/focus) clears.
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markAllNotificationsReadAction } from "@/app/actions";

export function MarkAllReadButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onClick() {
    startTransition(async () => {
      await markAllNotificationsReadAction();
      router.refresh();
    });
  }

  return (
    <Button variant="outline" size="sm" onClick={onClick} disabled={pending}>
      <CheckCheck className="size-4" />
      {pending ? "Marking…" : "Mark all as read"}
    </Button>
  );
}
