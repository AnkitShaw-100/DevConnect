"use client";

// GIF picker (Milestone 17). A toolbar button that opens a popover with a
// search box and a grid of GIF results from /api/gifs (Tenor, proxied so the
// key stays server-side). Picking a GIF calls `onPick(url)` with the full-size
// GIF URL, which is appended to the post's images. `onBlocked` (logged out) runs
// instead of opening.
import { useEffect, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Search } from "lucide-react";
import { composerButton } from "@/components/feed/composer-button";
import { Button } from "@/components/ui/button";

export function GifPicker({ onPick, disabled, onBlocked }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [gifs, setGifs] = useState([]);
  const [provider, setProvider] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | ready | error | unconfigured
  const seq = useRef(0);

  // Fetch (debounced) whenever the popover is open and the query changes.
  useEffect(() => {
    if (!open) return;
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      setStatus("loading");
      try {
        const res = await fetch(`/api/gifs?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        if (mine !== seq.current) return; // a newer query superseded this one
        if (data.configured === false) {
          setStatus("unconfigured");
          setGifs([]);
        } else {
          setGifs(data.gifs ?? []);
          setProvider(data.provider ?? "");
          setStatus("ready");
        }
      } catch {
        if (mine === seq.current) setStatus("error");
      }
    }, query ? 300 : 0);
    return () => clearTimeout(t);
  }, [open, query]);

  return (
    <Popover.Root open={open} onOpenChange={onBlocked ?? setOpen}>
      <Popover.Trigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className={composerButton}
            aria-label="Add a GIF"
            title="Add a GIF"
            disabled={disabled}
          />
        }
      >
        {/* Drawn to match the 20px line icons beside it. */}
        <span className="flex h-[18px] items-center rounded-[5px] border-2 border-current px-0.5 text-[9px] leading-none font-extrabold">
          GIF
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
          <Popover.Popup className="w-[22rem] max-w-[90vw] rounded-2xl bg-background p-3 text-foreground shadow-[0_0_24px] shadow-foreground/15 ring-1 ring-foreground/20 outline-none">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Tenor GIFs…"
                aria-label="Search GIFs"
                autoFocus
                className="h-9 w-full rounded-lg border border-border bg-background pr-3 pl-8 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring"
              />
            </div>

            <div className="h-64 overflow-y-auto">
              {status === "loading" && (
                <p className="py-8 text-center text-sm text-muted-foreground">Searching…</p>
              )}
              {status === "unconfigured" && (
                <p className="px-2 py-8 text-center text-sm text-muted-foreground">
                  GIF search isn&apos;t set up yet. Add a Tenor API key to enable it.
                </p>
              )}
              {status === "error" && (
                <p className="py-8 text-center text-sm text-destructive">
                  Couldn&apos;t load GIFs. Try again.
                </p>
              )}
              {status === "ready" && gifs.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">No GIFs found.</p>
              )}
              {status === "ready" && gifs.length > 0 && (
                <ul className="grid grid-cols-2 gap-1.5">
                  {gifs.map((gif) => (
                    <li key={gif.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onPick(gif.url);
                          setOpen(false);
                        }}
                        className="block w-full overflow-hidden rounded-lg bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                        aria-label={`Add GIF: ${gif.alt}`}
                      >
                        {/* Remote Tenor preview; next/image can't optimise it. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={gif.preview}
                          alt={gif.alt}
                          loading="lazy"
                          className="h-28 w-full object-cover"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="pt-1 text-center text-[10px] text-muted-foreground">
              Powered by {provider || "GIPHY / Tenor"}
            </p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
