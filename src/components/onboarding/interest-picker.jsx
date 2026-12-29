"use client";

// Interest onboarding picker (Milestone 8). The user toggles tag chips; on save
// the chosen slugs go to setInterestsAction, which validates them against real
// Tag rows on the server. Also used to edit interests later (pre-selected).
import { useState } from "react";
import { AppLink } from "@/components/shared/app-link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { attempt } from "@/lib/attempt";
import { setInterestsAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LIMITS } from "@/lib/validation";
import { paths } from "@/lib/paths";

export function InterestPicker({ options, initialSelected = [] }) {
  const router = useRouter();
  const [selected, setSelected] = useState(() => new Set(initialSelected));
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);

  const atLimit = selected.size >= LIMITS.maxInterests;

  function toggle(slug) {
    setFormError("");
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else if (next.size < LIMITS.maxInterests) next.add(slug);
      return next;
    });
  }

  async function onSave() {
    setFormError("");
    setPending(true);
    const result = await attempt(setInterestsAction([...selected]));
    setPending(false);
    if (!result.ok) {
      setFormError(result.error?.message ?? "Could not save your interests.");
      return;
    }
    router.push(paths.profile);
    router.refresh();
  }

  return (
    <div className="mx-auto w-full max-w-2xl pb-6">
      <Card className="gap-6 py-6 in-[main]:border-b-0">
        <CardHeader>
          <CardTitle className="text-xl">What are you into?</CardTitle>
          <CardDescription>
            Pick the topics you want to see more of. We&apos;ll use these to tailor your feed. You
            can change them anytime.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {options.length === 0 ? (
            <p className="text-[15px] text-muted-foreground">
              No topics available yet. Check back once there are posts to learn from.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label="Topics">
              {options.map((option) => {
                const isSelected = selected.has(option.slug);
                return (
                  <li key={option.slug}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => toggle(option.slug)}
                      disabled={!isSelected && atLimit}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                        isSelected
                          ? "bg-brand text-brand-foreground ring-brand"
                          : "bg-transparent text-foreground ring-foreground/15 hover:bg-muted"
                      )}
                    >
                      {isSelected && <Check className="size-3.5" aria-hidden="true" />}
                      {option.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {selected.size} selected{atLimit ? ` (max ${LIMITS.maxInterests})` : ""}
            </p>
            <div className="flex items-center gap-2">
              <AppLink
                href={paths.home}
                className="text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Skip for now
              </AppLink>
              <Button onClick={onSave} disabled={pending} className="rounded-full">
                {pending ? "Saving…" : "Save interests"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
