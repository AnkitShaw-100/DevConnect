import { prisma } from "@/lib/db";

// Read-only database health check. Proves the app's Prisma client reaches the
// database at request time. Reading `request` keeps it dynamic (never run at
// build, so a build needs no database).
export async function GET(request) {
  new URL(request.url);
  try {
    const [users, posts, comments, likes] = await Promise.all([
      prisma.user.count(),
      prisma.post.count(),
      prisma.comment.count(),
      prisma.like.count(),
    ]);
    return Response.json({ ok: true, counts: { users, posts, comments, likes } });
  } catch (error) {
    return Response.json({ ok: false, error: error.message }, { status: 503 });
  }
}
