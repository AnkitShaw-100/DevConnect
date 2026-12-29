// Edge-safe Auth.js base config: no Prisma, no Node-only crypto, so it can be
// imported anywhere (including a future proxy.ts). The Credentials provider —
// which needs the database and scrypt — is added in auth.js, which runs in the
// Node runtime only.
//
// Sessions are JWT (not database). Auth.js *requires* JWT when a Credentials
// provider is used, and JWT also means no DB round-trip per request, so reading
// the session never needs an edge-incompatible Prisma call.
export const authConfig = {
  trustHost: true,
  session: { strategy: "jwt" },
  // Failed provider sign-ins come back to /login?error=..., which explains them.
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // Copy our own fields onto the token at sign-in so the session carries them
    // without a database lookup.
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
        token.accountRole = user.accountRole;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.username = token.username;
        session.user.accountRole = token.accountRole;
      }
      return session;
    },
  },
  providers: [], // real providers live in auth.js
};
