"use client";

// Navbar messages island (Milestone 20). Same shape as the notification bell:
// a small CLIENT island so the root layout stays static. It polls the unread
// conversation count after mount, on focus, on route change, and every 20s
// (chat is time-sensitive), then shows a badge linking to the messages page.
import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircleMore } from "lucide-react";
import { CountBadge } from "@/components/layout/count-badge";
import { NavLabel, NavLink } from "@/components/layout/nav-link";
import { paths } from "@/lib/paths";

function MailLink({ count }) {
  const label = count > 0 ? `Messages, ${count} unread` : "Messages";
  return (
    <NavLink href={paths.messages} variant="navbar" aria-label={label} title="Messages">
      <MessageCircleMore className="size-5" aria-hidden="true" />
      <NavLabel>Messages</NavLabel>
      <CountBadge count={count} />
    </NavLink>
  );
}

function LiveMail() {
  const [count, setCount] = useState(0);
  const pathname = usePathname();

  const refresh = useCallback(() => {
    fetch("/api/messages/unread-count", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { count: 0 }))
      .then((data) => setCount(Number(data?.count) || 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 20000);
    return () => {
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [refresh, pathname]);

  return <MailLink count={count} />;
}

export function MessagesIndicator() {
  return (
    <Suspense fallback={<MailLink count={0} />}>
      <LiveMail />
    </Suspense>
  );
}
