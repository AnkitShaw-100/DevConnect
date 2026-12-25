// /api/health — a cheap liveness probe (Milestone 14). Says the app process is
// up and serving; it does NOT touch the database (that's /api/health/db). Kept
// request-time (reads request.url) so it is never prerendered to a stale body.
import { handle, json } from "@/server/http";

export const GET = handle(async (request) => {
  new URL(request.url); // keep this dynamic under cacheComponents
  return json({
    status: "ok",
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});
