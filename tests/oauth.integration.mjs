// Google / GitHub sign-in (needs a running database; no provider keys needed:
// the provider's servers are simulated). Run with: npm run test:db
import "dotenv/config";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { Auth, customFetch, skipCSRFCheck } from "@auth/core";
import { getToken } from "@auth/core/jwt";
import GitHub from "@auth/core/providers/github";
import { authConfig } from "../src/auth.config.js";
import { prisma } from "../src/lib/db.js";
import { oauthSignIn } from "../src/server/oauth-sign-in.js";
import { signInWithProvider, usernameFrom } from "../src/server/services/oauth.js";
import { registerUser } from "../src/server/services/users.js";

const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const handle = (name) => `oa_${name}_${tag}`;
const login = (name, extra = {}) => ({
  provider: "github",
  providerAccountId: `test-${name}-${tag}`,
  email: `${handle(name)}@example.com`,
  name: `Test ${name}`,
  handle: handle(name),
  image: "https://avatars.example.com/a.png",
  ...extra,
});

after(async () => {
  await prisma.user.deleteMany({
    where: { OR: [{ username: { contains: tag } }, { accounts: { some: { providerAccountId: { contains: tag } } } }] },
  });
  await prisma.$disconnect();
});

test("usernames are always valid and never come out empty", () => {
  assert.equal(usernameFrom("Zoë O'Hara-Smith"), "zoe_ohara_smith");
  assert.equal(usernameFrom("octo-cat"), "octo_cat");
  assert.equal(usernameFrom("李"), "dev");
  assert.equal(usernameFrom(undefined), "dev");
  assert.match(usernameFrom("x".repeat(80)), /^[a-z0-9_.]{3,30}$/);
});

test("the first sign-in creates a user, later ones return the same user", async () => {
  const first = await signInWithProvider(login("new"));
  assert.equal(first.username, handle("new"));
  assert.equal(first.accountRole, "USER");
  const row = await prisma.user.findUnique({ where: { id: first.id } });
  assert.equal(row.passwordHash, null);
  assert.equal(row.image, "https://avatars.example.com/a.png");

  // Matched by the provider's id, even after changing name and email there.
  const again = await signInWithProvider(login("new", { email: `moved_${tag}@example.com`, handle: "renamed" }));
  assert.equal(again.id, first.id);
});

test("an email that already has an account is refused, not taken over", async () => {
  const owner = await registerUser({
    name: "Owner",
    username: handle("owner"),
    email: `${handle("owner")}@example.com`,
    password: "a-strong-password",
  });
  await assert.rejects(
    signInWithProvider(login("thief", { email: `${handle("owner")}@EXAMPLE.com` })),
    (error) => error.status === 409
  );
  assert.equal(await prisma.account.count({ where: { userId: owner.id } }), 0);
});

test("a taken username gets a number, and a missing email is fine", async () => {
  const one = await signInWithProvider(login("same"));
  const two = await signInWithProvider(login("other", { handle: handle("same"), email: null }));
  assert.notEqual(two.id, one.id);
  assert.match(two.username, new RegExp(`^${usernameFrom(handle("same"))}_\\d+$`));
  assert.equal(two.email, null);
});

test("two sign-ins at the same moment make one user", async () => {
  const [a, b] = await Promise.all([signInWithProvider(login("twin")), signInWithProvider(login("twin"))]);
  assert.equal(a.id, b.id);
});

// --- The whole round trip through Auth.js, with GitHub's servers simulated ---

const ORIGIN = "http://localhost:3000";
const secret = "test-only-secret";

async function signInThroughGitHub(profile) {
  const github = GitHub({
    clientId: "id",
    clientSecret: "secret",
    // This step uses the global fetch, so it is replaced separately.
    userinfo: { url: "https://api.github.com/user", request: async () => profile },
  });
  github[customFetch] = async (input) => {
    const url = String(input?.url ?? input);
    if (url.includes("access_token")) return Response.json({ access_token: "t", token_type: "bearer", scope: "" });
    throw new Error(`Unexpected request: ${url}`);
  };
  const config = {
    ...authConfig,
    callbacks: { ...authConfig.callbacks, signIn: oauthSignIn },
    providers: [github],
    secret,
    basePath: "/api/auth",
    skipCSRFCheck,
  };
  const start = await Auth(
    new Request(`${ORIGIN}/api/auth/signin/github`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ callbackUrl: `${ORIGIN}/welcome` }),
    }),
    config
  );
  const cookies = (res) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const authorize = new URL(start.headers.get("location"));
  assert.equal(authorize.host, "github.com");
  assert.equal(authorize.searchParams.get("redirect_uri"), `${ORIGIN}/api/auth/callback/github`);

  const back = new URL(`${ORIGIN}/api/auth/callback/github?code=abc`);
  const state = authorize.searchParams.get("state");
  if (state) back.searchParams.set("state", state);
  const done = await Auth(new Request(back, { headers: { cookie: cookies(start) } }), config);
  const token = await getToken({ req: new Request(ORIGIN, { headers: { cookie: cookies(done) } }), secret });
  return { location: done.headers.get("location"), token };
}

test("a GitHub sign-in ends with our own user on the session", async () => {
  const profile = { id: `test-flow-${tag}`, login: handle("flow"), name: "Flow", email: `${handle("flow")}@example.com`, avatar_url: "https://a.example.com/f.png" };
  const { location, token } = await signInThroughGitHub(profile);
  assert.equal(location, `${ORIGIN}/welcome`);
  const user = await prisma.user.findUnique({ where: { username: handle("flow") } });
  assert.equal(token.id, user.id);
  assert.equal(token.username, handle("flow"));
  assert.equal(token.accountRole, "USER");
});

test("a GitHub sign-in with someone else's email goes back to the form, signed out", async () => {
  const profile = { id: `test-clash-${tag}`, login: handle("clash"), name: "Clash", email: `${handle("owner")}@example.com`, avatar_url: "" };
  const { location, token } = await signInThroughGitHub(profile);
  assert.match(location, /\/login\?error=EmailInUse$/);
  assert.equal(token, null);
});
