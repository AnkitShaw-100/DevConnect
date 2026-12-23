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
