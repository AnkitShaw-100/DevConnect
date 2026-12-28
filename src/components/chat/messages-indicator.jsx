"use client";

// Navbar messages island (Milestone 20). Same shape as the notification bell:
// a small CLIENT island so the root layout stays static. It polls the unread
// conversation count after mount, on focus, on route change, and every 20s
// (chat is time-sensitive), then shows a badge linking to the messages page.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mail } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { paths } from "@/lib/paths";

function MailLink({ count }) {
  const label = count > 0 ? `Messages, ${count} unread` : "Messages";
  return (
    <Link
      href={paths.messages}
      aria-label={label}
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon-lg" }),
        "relative rounded-full text-muted-foreground"
      )}
    >
      <Mail className="size-5" />
      {count > 0 && (
        <span
          className="absolute -top-0.5 -right-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-brand-foreground ring-2 ring-background"
          aria-hidden="true"
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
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
