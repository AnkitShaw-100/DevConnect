import { Input } from "@/components/ui/input";

// Tall field whose label sits inside and moves up once there is text or focus.
export function AuthField({ id, label, error, ...props }) {
  const errorId = `${id}-error`;
  return (
    <div>
      <div className="relative">
        <Input
          id={id}
          name={id}
          required
          placeholder=" " // lets CSS tell an empty field from a filled one
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : undefined}
          className="peer h-14 rounded-md border-foreground/35 bg-transparent px-3 pt-6 pb-1.5 text-base focus-visible:ring-1 aria-invalid:ring-0 md:text-base dark:bg-transparent"
          {...props}
        />
        <label
          htmlFor={id}
          className="pointer-events-none absolute top-2 left-3 text-xs text-muted-foreground transition-all peer-placeholder-shown:top-4 peer-placeholder-shown:text-base peer-focus:top-2 peer-focus:text-xs peer-focus:text-brand-soft-foreground"
        >
          {label}
        </label>
      </div>
      {error && (
        <p id={errorId} className="mt-1 px-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
