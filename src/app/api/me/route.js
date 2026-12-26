// /api/me — the signed-in user's shell summary. The app shell (navbar account
// area, sidebar profile card) is part of the STATIC layout and can't read the
// session server-side without making every page dynamic (the M11 cutover). So
// those pieces are client islands that read this endpoint instead — same
// approach as the notification bell.
//
// Logged out -> { authenticated: false } (200, never 401), so the fetch on a
// public page logs no console error.
import { handle, json } from "@/server/http";
import { getOptionalUser } from "@/server/current-user";
import { getShellCounts } from "@/server/services/users";

export const GET = handle(async (request) => {
  new URL(request.url); // reading the URL keeps this request-time (never prerendered)
  const user = await getOptionalUser();
  if (!user) return json({ authenticated: false });

  const stats = await getShellCounts(user.id);
  return json({
    authenticated: true,
    // Only safe, public-facing fields — never email / passwordHash.
    user: {
      name: user.name,
      username: user.username,
      role: user.role,
      avatarColor: user.avatarColor,
      image: user.image,
      bannerImage: user.bannerImage,
    },
    stats,
  });
});
