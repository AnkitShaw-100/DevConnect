"use client";

// Sign-in: Google, GitHub, or email and password. redirect:false so a wrong
// password shows an inline error instead of a full-page bounce.
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { AuthField } from "@/components/auth/auth-field";
import { AuthPage } from "@/components/auth/auth-page";
import { OAuthButtons, OrDivider } from "@/components/auth/oauth-buttons";
import { Button } from "@/components/ui/button";
import { paths } from "@/lib/paths";

// Why a Google or GitHub sign-in came back here (/login?error=...).
const PROVIDER_ERRORS = {
  EmailInUse: "That email already has a DevConnect account. Sign in with your password instead.",
  AccessDenied: "Sign-in was cancelled.",
};

function ProviderError() {
  const code = useSearchParams().get("error");
  if (!code) return null;
  return (
    <p role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {PROVIDER_ERRORS[code] ?? "That sign-in didn't work. Please try again."}
    </p>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [values, setValues] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const update = (field) => (event) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setPending(true);
    const result = await signIn("credentials", { ...values, redirect: false });
    setPending(false);
    if (result?.error) {
      setError("Invalid email or password.");
      return;
    }
    router.push(paths.home);
    router.refresh();
  }

  return (
    <AuthPage
      title="Sign in to DevConnect"
      subtitle="Welcome back."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link href="/register" className="font-semibold text-brand-soft-foreground hover:underline focus-visible:underline focus-visible:outline-none">
            Sign up
          </Link>
        </>
      }
    >
      {/* Read in the browser, so the page itself stays static. */}
      <Suspense fallback={null}>
        <ProviderError />
      </Suspense>
      <OAuthButtons quiet />
      <div className="my-5">
        <OrDivider />
      </div>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={update("email")}
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={values.password}
          onChange={update("password")}
        />
        <Button type="submit" variant="brand" disabled={pending} className="h-11 w-full rounded-full text-[15px] font-bold">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </AuthPage>
  );
}
