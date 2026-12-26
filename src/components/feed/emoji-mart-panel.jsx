"use client";

// The actual emoji-mart panel (Milestone 17), split out so it can be lazily
// loaded: the full emoji dataset (~hundreds of KB) is only fetched when the
// picker is first opened, never in the initial bundle. Picking an emoji inserts
// its NATIVE unicode character into the post text.
//
// Rendering uses the NATIVE set (the browser's own emoji font) rather than an
// image set like "google": image sets load sprite sheets from a CDN, which ad
// blockers / Brave Shields block — leaving every emoji as a broken "#" tile.
// Native rendering has no external dependency, so it always works, and the
// posted character is identical regardless of which set drew the picker.
import { useEffect, useState } from "react";
import data from "@emoji-mart/data";
import Picker from "@emoji-mart/react";

// Match the app's current theme (it defaults to the .dark class, with a light
// :root). emoji-mart wants "light" | "dark"; read the html class on mount.
function useAppTheme() {
  const [theme, setTheme] = useState("dark");
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.classList.contains("dark") ? "dark" : "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

export default function EmojiMartPanel({ onPick }) {
  const theme = useAppTheme();
  return (
    <Picker
      data={data}
      set="native"
      theme={theme}
      onEmojiSelect={(emoji) => onPick(emoji.native)}
      previewPosition="none"
      skinTonePosition="none"
      navPosition="top"
      maxFrequentRows={2}
      perLine={8}
    />
  );
}
