// Auth.js (NextAuth v5) entry point. Node runtime only — it reaches the
// database and runs scrypt in the Credentials authorize() step.
//
// Exports:
//   handlers  -> the /api/auth/[...nextauth] GET/POST route
//   auth      -> read the session in server code (route handlers, actions, RSC)
//   signIn/out-> server-side sign in / out helpers
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config.js";
import { prisma } from "./lib/db.js";
import { verifyPassword } from "./lib/password.js";
import { loginSchema } from "./lib/schemas.js";
import { RL, enforce, ipFromHeaders } from "./server/rate-limit.js";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      // Return a user object on success, or null on any failure. Returning null
      // (never throwing with details) avoids leaking whether the email exists.
      async authorize(raw, request) {
        // Rate limit sign-in attempts per IP before any DB/scrypt work, to
        // blunt credential stuffing. Over the limit is treated as a failed
        // sign-in (null) so it never leaks whether an account exists.
        try {
          await enforce(RL.auth, `ip:${ipFromHeaders(request?.headers ?? new Headers())}`);
        } catch {
          return null;
        }

        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;

        const email = parsed.data.email.trim().toLowerCase();
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user?.passwordHash) return null;

        const ok = await verifyPassword(parsed.data.password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          username: user.username,
          name: user.name,
          email: user.email,
          accountRole: user.accountRole,
        };
      },
    }),
  ],
});
