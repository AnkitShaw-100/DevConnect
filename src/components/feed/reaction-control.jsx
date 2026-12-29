"use client";

// A like button that also offers the other reactions (Milestone 22), for posts
// and comments. Tapping it likes, or takes your reaction back. The other
// reactions open on hover, on a long press (touch), or from the "More reactions"
// button, which appears when reached with the keyboard.
//
// `as` is the button component to draw; it gets `children` and any other props.
import { useEffect, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { SmilePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { REACTIONS, getReaction, rankReactions } from "@/lib/reactions";
import { cn } from "@/lib/utils";

const HOVER_MS = 350;
const LEAVE_MS = 250;
const PRESS_MS = 450;

export function ReactionControl({ as: MainButton, current, subject, disabled, onReact, children, ...props }) {
  const [open, setOpen] = useState(false);
  const [focusMenu, setFocusMenu] = useState(false); // only when opened by keyboard
  const anchorRef = useRef(null);
  const timer = useRef(null);
  const longPressed = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  function later(ms, action) {
    clearTimeout(timer.current);
    timer.current = setTimeout(action, ms);
  }
  const hover = {
    onPointerEnter: (event) => {
      if (event.pointerType !== "mouse" || disabled) return;
      later(HOVER_MS, () => {
        setFocusMenu(false);
        setOpen(true);
      });
    },
    onPointerLeave: (event) => event.pointerType === "mouse" && later(LEAVE_MS, () => setOpen(false)),
  };

  function choose(type) {
    clearTimeout(timer.current);
    setOpen(false);
    onReact(type === current ? null : type);
  }

  const label = getReaction(current)?.label;
  const buttonProps = {
    disabled,
    "aria-pressed": Boolean(current),
    "aria-label":
      current === null
        ? `Like ${subject}`
        : current === "LIKE"
          ? `Unlike ${subject}`
          : `Remove your ${label} reaction from ${subject}`,
    onPointerDown: (event) => {
      longPressed.current = false;
      if (event.pointerType === "mouse") return;
      later(PRESS_MS, () => {
        longPressed.current = true;
        setFocusMenu(false);
        setOpen(true);
      });
    },
    onPointerUp: (event) => event.pointerType !== "mouse" && clearTimeout(timer.current),
    onPointerCancel: () => clearTimeout(timer.current),
    onContextMenu: (event) => longPressed.current && event.preventDefault(),
    onClick: () => {
      if (longPressed.current) {
        longPressed.current = false; // the press opened the menu
        return;
      }
      choose(current ?? "LIKE");
    },
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <span ref={anchorRef} className="inline-flex touch-manipulation items-center select-none" {...hover}>
        <MainButton {...props} {...buttonProps}>
          {children}
        </MainButton>
        <Popover.Trigger
          disabled={disabled}
          onClick={() => setFocusMenu(true)}
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="sr-only rounded-full focus-visible:not-sr-only"
              aria-label={`More reactions to ${subject}`}
            />
          }
        >
          <SmilePlus />
        </Popover.Trigger>
      </span>
      <Popover.Portal>
        <Popover.Positioner anchor={anchorRef} side="top" align="start" sideOffset={4} className="z-50">
          <Popover.Popup
            initialFocus={focusMenu}
            finalFocus={focusMenu}
            aria-label="Choose a reaction"
            className="flex gap-0.5 rounded-full bg-background p-1 shadow-[0_0_24px] shadow-foreground/15 ring-1 ring-foreground/20 outline-none"
            {...hover}
          >
            {REACTIONS.map(({ type, emoji, label: name }) => (
              <button
                key={type}
                type="button"
                title={name}
                aria-label={name}
                aria-pressed={type === current}
                onClick={() => choose(type)}
                className={cn(
                  "flex size-10 items-center justify-center rounded-full text-2xl leading-none outline-none transition-transform hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring motion-safe:hover:scale-115",
                  type === current && "bg-brand-soft"
                )}
              >
                <span aria-hidden="true">{emoji}</span>
              </button>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

// The most used reactions as small emoji, e.g. "🎉❤️". Hover for the numbers.
export function ReactionSummary({ counts, className }) {
  const ranked = rankReactions(counts);
  if (ranked.length === 0) return null;
  const text = ranked.map(({ label, count }) => `${count} ${label}`).join(", ");
  return (
    <span className={cn("inline-flex items-center", className)} title={text}>
      <span aria-hidden="true" className="text-sm leading-none">
        {ranked.slice(0, 3).map(({ emoji }) => emoji).join("")}
      </span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
