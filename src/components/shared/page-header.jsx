// Title + optional subtitle at the top of every route; stays in view (below the
// top bar on phones).
export function PageHeader({ title, description }) {
  return (
    <div className="sticky top-14 z-20 border-b border-border bg-background/85 px-4 py-3 backdrop-blur md:top-0">
      <h1 className="text-lg font-bold tracking-tight text-foreground">{title}</h1>
      {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
    </div>
  );
}
