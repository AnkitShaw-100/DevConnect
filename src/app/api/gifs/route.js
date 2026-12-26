// /api/gifs — GIF search proxy (Milestone 17).
// GET ?q=<query> returns a slim list of GIFs. Works with EITHER provider,
// whichever key is set in .env: Giphy (GIPHY_API_KEY) is preferred for its
// simpler signup, else Tenor (TENOR_API_KEY, Google's GIF API). The key stays
// server-side (never shipped to the client). Signed-in only and rate-limited.
// With no query it returns trending/featured GIFs.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";

const LIMIT = 24;

// --- Giphy ------------------------------------------------------------------
async function searchGiphy(key, q) {
  const base = q ? "https://api.giphy.com/v1/gifs/search" : "https://api.giphy.com/v1/gifs/trending";
  const params = new URLSearchParams({ api_key: key, limit: String(LIMIT), rating: "pg-13" });
  if (q) params.set("q", q);
  const res = await fetch(`${base}?${params}`, { cache: "no-store" });
  if (!res.ok) return null;
  const data = await res.json();
  return (data.data ?? [])
    .map((g) => {
      const full = g.images?.original;
      const preview = g.images?.fixed_width ?? full;
      if (!full?.url) return null;
      return {
        id: g.id,
        url: full.url,
        preview: preview?.url ?? full.url,
        alt: g.title || "GIF",
        width: Number(full.width) || null,
        height: Number(full.height) || null,
      };
    })
    .filter(Boolean);
}

// --- Tenor (Google) ---------------------------------------------------------
async function searchTenor(key, q) {
  const base = q ? "https://tenor.googleapis.com/v2/search" : "https://tenor.googleapis.com/v2/featured";
  const params = new URLSearchParams({
    key,
    client_key: "devconnect",
    limit: String(LIMIT),
    media_filter: "tinygif,gif",
    contentfilter: "medium",
  });
  if (q) params.set("q", q);
  const res = await fetch(`${base}?${params}`, { cache: "no-store" });
  if (!res.ok) return null;
  const data = await res.json();
  return (data.results ?? [])
    .map((r) => {
      const full = r.media_formats?.gif;
      const preview = r.media_formats?.tinygif ?? full;
      if (!full?.url) return null;
      return {
        id: r.id,
        url: full.url,
        preview: preview?.url ?? full.url,
        alt: r.content_description || "GIF",
        width: full.dims?.[0] ?? null,
        height: full.dims?.[1] ?? null,
      };
    })
    .filter(Boolean);
}

export const GET = handle(async (request) => {
  const user = await getCurrentUser(); // compose is signed-in only
  await enforceRequest(RL.gif, request, user);

  const url = new URL(request.url); // reading the URL keeps this request-time
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);

  const giphy = process.env.GIPHY_API_KEY;
  const tenor = process.env.TENOR_API_KEY;
  const provider = giphy ? "GIPHY" : tenor ? "Tenor" : null;
  if (!provider) {
    // Not configured: the picker shows a friendly setup hint; nothing else breaks.
    return json({ gifs: [], configured: false });
  }

  const gifs = giphy ? await searchGiphy(giphy, q) : await searchTenor(tenor, q);
  if (gifs === null) {
    return json({ gifs: [], configured: true, provider, error: "GIF search is unavailable right now." });
  }
  return json({ gifs, configured: true, provider });
});
