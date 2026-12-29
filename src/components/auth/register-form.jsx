"use client";

// Sign-up: Google, GitHub, or "Create account", which opens the email form. That
// calls the registerAction server action (which re-validates and enforces
// uniqueness on the server), then signs the new user in.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { attempt } from "@/lib/attempt";
import { registerAction } from "@/app/actions";
import { AuthField } from "@/components/auth/auth-field";
import { AuthPage } from "@/components/auth/auth-page";
import { OAuthButtons, OrDivider } from "@/components/auth/oauth-buttons";
import { Button, buttonVariants } from "@/components/ui/button";
import { paths } from "@/lib/paths";
import { cn } from "@/lib/utils";

const FIELDS = [
  { name: "name", label: "Name", type: "text", autoComplete: "name" },
  { name: "username", label: "Username", type: "text", autoComplete: "username" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "password", label: "Password", type: "password", autoComplete: "new-password" },
];

export function RegisterForm() {
  const router = useRouter();
  const [withEmail, setWithEmail] = useState(false);
  const [values, setValues] = useState({ name: "", username: "", email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);

  const update = (field) => (event) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setErrors({});
    setFormError("");
    setPending(true);

    const result = await attempt(registerAction(values));
    if (!result.ok) {
      setPending(false);
      if (result.error?.details) setErrors(result.error.details);
      else setFormError(result.error?.message ?? "Could not create your account.");
      return;
    }

    // Account created — sign them straight in.
    const signInResult = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });
    setPending(false);
    if (signInResult?.error) {
      router.push("/login");
      return;
    }
    // New accounts go straight to interest onboarding (Milestone 8).
    router.push(paths.onboarding);
    router.refresh();
  }

  if (!withEmail) {
    return (
      <AuthPage title="Where developers connect" subtitle="Join today.">
        <OAuthButtons />
        <div className="my-3">
          <OrDivider />
        </div>
        <Button
          type="button"
          variant="brand"
          className="h-11 w-full rounded-full text-[15px] font-bold"
          onClick={() => setWithEmail(true)}
        >
          Create account
        </Button>
        <h2 className="mt-12 mb-4 text-[17px] font-bold text-foreground">Already have an account?</h2>
        <Link
          href="/login"
          className={cn(
            buttonVariants({ variant: "outline" }),
            "h-11 w-full rounded-full text-[15px] font-bold text-brand-soft-foreground hover:text-brand-soft-foreground"
          )}
        >
          Sign in
        </Link>
      </AuthPage>
    );
  }

  return (
    <AuthPage title="Create your account">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
        {FIELDS.map(({ name, ...field }, index) => (
          <AuthField
            key={name}
            id={name}
            {...field}
            autoFocus={index === 0} // they just asked for this form
            error={errors[name]}
            value={values[name]}
            onChange={update(name)}
          />
        ))}
        <Button
          type="submit"
          variant="brand"
          disabled={pending}
          className="mt-2 h-12 w-full rounded-full text-[15px] font-bold"
        >
          {pending ? "Creating account…" : "Create account"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-10 w-full rounded-full"
          disabled={pending}
          onClick={() => setWithEmail(false)}
        >
          Other ways to sign up
        </Button>
      </form>
    </AuthPage>
  );
}
