// User service: account registration. Pure async over Prisma + scrypt, so it's
// testable in plain Node and reused by the registerAction server action.
import { prisma } from "../../lib/db.js";
import { registerSchema, parse } from "../../lib/schemas.js";
import { conflict } from "../errors.js";
import { hashPassword } from "../../lib/password.js";

// Avatar colours mirror the format in src/data/developers.js: a light tint plus
// a solid dark fill (see the theme notes on why dark is -950, not transparent).
const AVATAR_COLORS = [
  "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
];

// Deterministic colour from the username, so an avatar doesn't change on reload.
function pickAvatarColor(seed) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export async function registerUser(input) {
  const data = parse(registerSchema, input);
  const email = data.email.toLowerCase();
  const username = data.username.toLowerCase();

  // One lookup covers both unique constraints; report the specific clash.
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { username }] },
    select: { email: true, username: true },
  });
  if (existing?.email === email) throw conflict("That email is already registered.");
  if (existing) throw conflict("That username is taken.");

  const passwordHash = await hashPassword(data.password);
  return prisma.user.create({
    data: {
      username,
      email,
      passwordHash,
      name: data.name,
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: pickAvatarColor(username),
      skills: [],
    },
    select: { id: true, username: true, name: true, email: true, accountRole: true },
  });
}
