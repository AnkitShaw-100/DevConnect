"use client";

// Tells the server which posts the viewer has seen or opened (Milestone 24), so
// "For you" can move on from them. Losing a report does no harm, so failures are
// ignored.
import { useEffect, useRef } from "react";
import { LIMITS } from "@/lib/validation";

const SEEN_AFTER_MS = 1000; // on screen this long, not just scrolled past
const SEND_EVERY_MS = 5000;

function report(body) {
  // keepalive: still sent when the page is being left.
  fetch("/api/impressions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

// Watches the cards of `posts` inside the element of `listRef`. A post counts once
// half of it, or half a screen of it, stayed visible; each is reported once.
export function useSeenPosts(listRef, posts) {
  const reported = useRef(new Set());
  const waiting = useRef(new Set());

  useEffect(() => {
    const queue = waiting.current;
    function send() {
      const ids = [...queue];
      queue.clear();
      for (let i = 0; i < ids.length; i += LIMITS.impressionBatch) {
        report({ seen: ids.slice(i, i + LIMITS.impressionBatch) });
      }
    }
    const onHide = () => document.visibilityState === "hidden" && send();
    const interval = setInterval(send, SEND_EVERY_MS);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onHide);
      send();
    };
  }, []);

  useEffect(() => {
    const timers = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, intersectionRatio, intersectionRect, rootBounds } of entries) {
          const visible =
            intersectionRatio >= 0.5 || (rootBounds && intersectionRect.height >= rootBounds.height / 2);
          if (visible && !timers.has(target)) {
            const seen = () => {
              if (document.visibilityState === "hidden") return;
              reported.current.add(target.id);
              waiting.current.add(target.id);
              observer.unobserve(target);
            };
            timers.set(target, setTimeout(seen, SEEN_AFTER_MS));
          } else if (!visible) {
            clearTimeout(timers.get(target));
            timers.delete(target);
          }
        }
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5] }
    );
    for (const { id } of posts ?? []) {
      const card = !reported.current.has(id) && listRef.current?.querySelector(`#${CSS.escape(id)}`);
      if (card) observer.observe(card);
    }
    return () => {
      observer.disconnect();
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, [listRef, posts]);
}

// On a post's page: reports it as opened. Renders nothing.
export function ReportOpened({ postId }) {
  useEffect(() => report({ opened: postId }), [postId]);
  return null;
}
