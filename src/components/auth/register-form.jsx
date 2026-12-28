"use client";

// Registration form. Calls the registerAction server action (which re-validates
// and enforces uniqueness on the server), then signs the new user in.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { registerAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { paths } from "@/lib/paths";

const FIELDS = [
  { name: "name", label: "Name", type: "text", autoComplete: "name" },
  { name: "username", label: "Username", type: "text", autoComplete: "username" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "password", label: "Password", type: "password", autoComplete: "new-password" },
];

export function RegisterForm() {
  const router = useRouter();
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

    const result = await registerAction(values);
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

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col justify-center py-8">
      <Card size="default" className="gap-6 py-6 in-[main]:border-b-0">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Create your account</CardTitle>
          <CardDescription>Join DevConnect — it only takes a moment.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            {FIELDS.map((field) => {
              const errorId = `${field.name}-error`;
              const hasError = Boolean(errors[field.name]);
              return (
                <div key={field.name} className="flex flex-col gap-1.5">
                  <label htmlFor={field.name} className="text-sm font-medium text-foreground">
                    {field.label}
                  </label>
                  <Input
                    id={field.name}
                    name={field.name}
                    type={field.type}
                    autoComplete={field.autoComplete}
                    required
                    value={values[field.name]}
                    onChange={update(field.name)}
                    aria-invalid={hasError || undefined}
                    aria-describedby={hasError ? errorId : undefined}
                  />
                  {hasError && (
                    <p id={errorId} className="text-xs text-destructive">
                      {errors[field.name]}
                    </p>
                  )}
                </div>
              );
            })}
            <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full rounded-full">
              {pending ? "Creating account…" : "Create account"}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
