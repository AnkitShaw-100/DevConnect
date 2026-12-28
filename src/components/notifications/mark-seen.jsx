"use client";

// Marks notifications as seen when their page is actually opened. Done from the
// browser, not while rendering the page: links prefetch pages, and a prefetch
// must not clear anything. The rows keep their "new" highlight for this visit.
import { useEffect } from "react";
import { markNotificationsSeenAction } from "@/app/actions";
import { announceRead } from "@/lib/unread-client";

export function MarkSeen({ upTo }) {
  useEffect(() => {
    markNotificationsSeenAction(upTo)
      .then((res) => res.ok && announceRead("notifications"))
      .catch(() => {}); // still unread; the next visit tries again
  }, [upTo]);
  return null;
}
