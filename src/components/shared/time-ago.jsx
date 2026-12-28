"use client";

import { formatDate, formatTimeAgo } from "@/lib/format";

// "5m", "3h", "2d", then the date. The server's text can be a moment older than
// the browser's, hence suppressHydrationWarning.
export function TimeAgo({ date }) {
  return (
    <time dateTime={date} title={formatDate(date)} suppressHydrationWarning>
      {formatTimeAgo(date)}
    </time>
  );
}
