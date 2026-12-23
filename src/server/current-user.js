import { prisma } from "../lib/db.js";
import { currentUsername } from "../data/current-user.js";
import { unauthorized } from "./errors.js";

// The signed-in user, resolved from the database. There's no auth yet, so this
// is a stub that always returns the seeded demo user. When Next.js auth lands
// (a later milestone), only this function changes: read the session, look up
// the user, and every route handler / server action gets the real user.
export async function getCurrentUser() {
  const user = await prisma.user.findUnique({ where: { username: currentUsername } });
  if (!user) {
    throw unauthorized("No current user. Run the database seed first.");
  }
  return user;
}
