import { BackButton } from "@/components/shared/back-button";

// Title + optional subtitle at the top of every route; stays in view (below the
// top bar on phones). `back` adds a back button, for pages opened from others.
export function PageHeader({ title, description, back = false }) {
  return (
    <div className="sticky top-14 z-20 border-b border-border bg-background/85 px-4 py-3 backdrop-blur md:top-0">
      <div className="flex items-center gap-3">
        {back && <BackButton />}
        <h1 className="text-lg font-bold tracking-tight text-foreground">{title}</h1>
      </div>
      {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
    </div>
  );
}
