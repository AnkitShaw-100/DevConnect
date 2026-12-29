// Auth.js signIn callback: after Google or GitHub confirms who someone is, finds
// or creates their DevConnect user and puts its id on the session. Returning a
// URL refuses the sign-in and sends them there (the login form explains why).
import { AppError } from "./errors.js";
import { signInWithProvider } from "./services/oauth.js";

export async function oauthSignIn({ user, account, profile }) {
  if (account?.type !== "oauth" && account?.type !== "oidc") return true; // email + password
  try {
    const found = await signInWithProvider({
      provider: account.provider,
      providerAccountId: account.providerAccountId,
      // Google says when it hasn't confirmed an address; then we don't keep it.
      email: profile?.email_verified === false ? null : user.email,
      name: profile?.name ?? user.name,
      handle: profile?.login, // GitHub only
      image: user.image,
    });
    // The jwt callback copies these onto the token (see auth.config.js).
    Object.assign(user, found);
    return true;
  } catch (error) {
    if (error instanceof AppError && error.status === 409) return "/login?error=EmailInUse";
    console.error(error);
    return "/login?error=SignInFailed";
  }
}
