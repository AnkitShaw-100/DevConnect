import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// Finds people. Topics are browsed from Explore and Trending technologies.
export function SearchBar({ className }) {
  return (
    // Native GET form: submitting navigates to /search?q=… (no client JS needed).
    <form role="search" action="/search" method="get" className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      {/* dark: overrides are needed: Input sets dark:bg-input/30, which beats plain bg-*. */}
      <Input
        type="search"
        name="q"
        placeholder="Search people by name"
        aria-label="Search people"
        className="h-10 rounded-full border-transparent bg-muted pl-9 shadow-none focus-visible:bg-background dark:bg-muted dark:focus-visible:bg-background"
      />
    </form>
  );
}
