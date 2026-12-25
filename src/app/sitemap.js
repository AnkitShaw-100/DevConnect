import { getAllDevelopers } from "@/lib/developers";
import { absoluteUrl } from "@/lib/site";
import { paths } from "@/lib/paths";

// XML sitemap (Milestone 13) at /sitemap.xml. Lists the public, indexable routes
// only — the static marketing/demo pages plus every developer profile. Private
// and signed-in routes (/home, /saved, /notifications, /profile, /onboarding,
// /search) are intentionally excluded and also disallowed in robots.
export default function sitemap() {
  const now = new Date();

  const staticRoutes = [
    { path: "/", changeFrequency: "daily", priority: 1 },
    { path: "/explore", changeFrequency: "daily", priority: 0.8 },
    { path: "/login", changeFrequency: "yearly", priority: 0.3 },
    { path: "/register", changeFrequency: "yearly", priority: 0.3 },
  ].map(({ path, changeFrequency, priority }) => ({
    url: absoluteUrl(path),
    lastModified: now,
    changeFrequency,
    priority,
  }));

  const developerRoutes = getAllDevelopers().map(({ username }) => ({
    url: absoluteUrl(paths.developer(username)),
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  return [...staticRoutes, ...developerRoutes];
}
