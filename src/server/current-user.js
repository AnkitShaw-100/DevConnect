// The signed-in user, resolved from the Auth.js session (JWT). Milestone 7
// replaced the hard-coded demo stub with this: the session carries the user id,
// and we load the full row so callers get accountRole, name, etc.
//
//   getCurrentUser()  -> the user, or throws 401 (use for writes / protected ops)
//   getOptionalUser() -> the user, or null (use for public reads)
import { prisma } from "../lib/db.js";
import { auth } from "../auth.js";
import { forbidden, unauthorized } from "./errors.js";

export async function getOptionalUser() {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  return prisma.user.findUnique({ where: { id } });
}

export async function getCurrentUser() {
  const user = await getOptionalUser();
  if (!user) throw unauthorized("You must be signed in.");
  return user;
}

// Server-side authorization: throw unless the user is an admin. Authentication
// never implies authorization — this is checked separately, on the server.
export function assertAdmin(user) {
  if (user?.accountRole !== "ADMIN") throw forbidden("Admins only.");
  return user;
}
