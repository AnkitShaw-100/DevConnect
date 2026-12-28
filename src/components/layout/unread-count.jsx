"use client";

// Live unread count, given to a render function. A client island, so the layout
// stays static. Refreshed on mount, tab focus, route change, when something is
// read, and every 20s.
import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { fetchUnread, onRead } from "@/lib/unread-client";

const POLL_MS = 20_000;

function LiveCount({ kind, children }) {
  const [count, setCount] = useState(0);
  const latest = useRef(0);
  const pathname = usePathname();

  useEffect(() => {
    const refresh = () => {
      const mine = ++latest.current;
      fetchUnread(kind)
        // Only the newest request counts: an older one may predate a read.
        .then((value) => mine === latest.current && setCount(value))
        .catch(() => {}); // keep the last known count; the next refresh retries
    };
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    const stop = onRead(kind, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      latest.current += 1; // drop whatever is still in flight
      clearInterval(timer);
      stop();
      window.removeEventListener("focus", refresh);
    };
  }, [kind, pathname]);

  return children(count);
}

export function UnreadCount({ kind, children }) {
  // usePathname() can suspend while a dynamic URL is prerendered (same reason
  // NavLink wraps it); the fallback renders with no count.
  return (
    <Suspense fallback={children(0)}>
      <LiveCount kind={kind}>{children}</LiveCount>
    </Suspense>
  );
}
