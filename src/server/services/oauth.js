// Accounts that sign in with Google or GitHub. Pure async over Prisma, so it is
// testable without a real provider.
import { randomInt } from "node:crypto";
import { prisma } from "../../lib/db.js";
import { conflict } from "../errors.js";
import { pickAvatarColor } from "./users.js";

const SESSION_FIELDS = { id: true, username: true, name: true, email: true, accountRole: true };

// A valid username (see the username rule in lib/schemas.js) from a GitHub login
// or a person's name: "Zoë O'Hara-Smith" -> "zoe_ohara_smith". Never made from
// the email address, which is private.
export function usernameFrom(text) {
  const base = String(text ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_.]/g, "")
    .replace(/^[_.]+|[_.]+$/g, "")
    .slice(0, 24);
  return base.length >= 3 ? base : `dev${base && `_${base}`}`;
}

async function findLinkedUser(provider, providerAccountId) {
  const account = await prisma.account.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    select: { user: { select: SESSION_FIELDS } },
  });
  return account?.user ?? null;
}

// The user behind a provider login, created on their first visit.
//
// An email that already belongs to someone is refused, never linked: sign-up
// here doesn't verify emails, so whoever registered it first may not own it, and
// linking would hand one person's account to the other.
export async function signInWithProvider({ provider, providerAccountId, email, name, handle, image }) {
  const existing = await findLinkedUser(provider, providerAccountId);
  if (existing) return existing;

  const address = email?.trim().toLowerCase() || null;
  const displayName = (name || handle || "Developer").trim().slice(0, 80);
  const base = usernameFrom(handle || name);

  for (let attempt = 0; ; attempt++) {
    if (address && (await prisma.user.findUnique({ where: { email: address }, select: { id: true } }))) {
      // Or this same login was just created by a parallel request.
      const linked = await findLinkedUser(provider, providerAccountId);
      if (linked) return linked;
      throw conflict("That email already has an account.");
    }
    const username = attempt === 0 ? base : `${base}_${randomInt(1000, 100000)}`;
    try {
      return await prisma.user.create({
        data: {
          username,
          email: address,
          name: displayName,
          role: "Developer",
          bio: "",
          location: "",
          avatarColor: pickAvatarColor(username),
          image: image?.startsWith("https://") ? image : null,
          skills: [],
          accounts: { create: { provider, providerAccountId } },
        },
        select: SESSION_FIELDS,
      });
    } catch (error) {
      // P2002: the username is taken, or a parallel sign-in got there first.
      if (error?.code !== "P2002" || attempt >= 5) throw error;
      const linked = await findLinkedUser(provider, providerAccountId);
      if (linked) return linked;
    }
  }
}
