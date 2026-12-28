import { CodeXml } from "lucide-react";
import { AppLink } from "@/components/shared/app-link";

export function Logo() {
  return (
    <AppLink
      href="/"
      className="flex shrink-0 items-center gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring"
      aria-label="DevConnect home"
    >
      <span className="flex size-8 items-center justify-center rounded-xl bg-brand text-brand-foreground">
        <CodeXml className="size-[18px]" strokeWidth={2.25} />
      </span>
      <span className="text-lg font-bold tracking-tight text-foreground md:max-lg:hidden">
        DevConnect
      </span>
    </AppLink>
  );
}
