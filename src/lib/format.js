// Fixed locale so server and client render identical text during hydration.
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatCount(value) {
  return compact.format(value);
}

const full = new Intl.NumberFormat("en-US");

// Exact count with grouping, e.g. 1871 -> "1,871". Used where a change of
// one must be visible (follower counts after following someone).
export function formatNumber(value) {
  return full.format(value);
}

// Absolute date, e.g. "Dec 23, 2026". Fixed locale/UTC so server-rendered
// dates are deterministic (no relative "ago" drift). Accepts an ISO string.
const dateFmt = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDate(iso) {
  const date = iso instanceof Date ? iso : new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateFmt.format(date);
}

// Short relative time, e.g. "5m", "3h", "2d"; older than a week falls back to
// the date. Depends on the clock, so use it only for content fetched in the
// browser, never in server-rendered markup (it would mismatch on hydration).
export function formatTimeAgo(iso, now = Date.now()) {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))}d`;
  return formatDate(iso);
}
