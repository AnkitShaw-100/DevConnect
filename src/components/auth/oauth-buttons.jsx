"use client";

// "Continue with Google / GitHub". Asks the server which providers are set up
// when pressed, so a missing key gives a clear message instead of an error page.
// `quiet` outlines them, for pages where another button is the main one.
import { useState } from "react";
import { FaGithub } from "react-icons/fa6";
import { FcGoogle } from "react-icons/fc";
import { getProviders, signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PROVIDERS = [
  { id: "google", name: "Google", Icon: FcGoogle },
  { id: "github", name: "GitHub", Icon: FaGithub },
];

export function OAuthButtons({ quiet = false }) {
  const [pending, setPending] = useState(null); // provider id
  const [error, setError] = useState("");

  async function start({ id, name }) {
    setPending(id);
    setError("");
    try {
      const available = await getProviders();
      if (!available?.[id]) {
        setError(`${name} sign-in isn't available yet. Please use your email.`);
        setPending(null);
        return;
      }
      // Leaves for the provider's page; /welcome picks where to land afterwards.
      await signIn(id, { redirectTo: "/welcome" });
    } catch {
      setError(`Couldn't reach ${name}. Please try again.`);
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {PROVIDERS.map((provider) => (
        <Button
          key={provider.id}
          type="button"
          variant={quiet ? "outline" : "default"}
          className={cn(
            "h-11 w-full gap-2.5 rounded-full text-[15px] font-semibold",
            !quiet && "bg-foreground text-background hover:bg-foreground/90"
          )}
          disabled={pending !== null}
          onClick={() => start(provider)}
        >
          <provider.Icon className="size-5" aria-hidden="true" />
          {pending === provider.id ? `Opening ${provider.name}…` : `Continue with ${provider.name}`}
        </Button>
      ))}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
