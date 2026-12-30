import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PublicProfile } from "@/components/profile/public-profile";
import { JsonLd } from "@/components/shared/json-ld";
import { parseUsernameParam } from "@/lib/developers";
import { absoluteUrl, siteName } from "@/lib/site";
import { paths } from "@/lib/paths";
import { getOptionalUser } from "@/server/current-user";
import { listByAuthor } from "@/server/services/posts";
import { getPublicProfile } from "@/server/services/users";

const loadViewer = cache(getOptionalUser);

// Whose profile to show, or null. Cached per request: the metadata and the page
// both ask.
const loadProfile = cache(async (param) => {
  await connection();
  const username = parseUsernameParam(param); // from the URL: validate before use
  if (!username) return null;
  const viewer = await loadViewer();
  const profile = await getPublicProfile(viewer, username);
  return profile && { profile, viewer };
});

// Their posts, asked for at the same time as the profile.
async function loadPosts(param) {
  await connection();
  const username = parseUsernameParam(param);
  return username ? listByAuthor(await loadViewer(), username) : [];
}

// Per-profile SEO (Milestone 13): a real title, blurb and canonical for each
// developer, so a shared profile link unfurls with that person's details. The
// OG image stays the branded site default.
export async function generateMetadata({ params }) {
  const { username } = await params;
  const loaded = await loadProfile(username);
  if (!loaded) return { title: "Developer not found" };

  const developer = loaded.profile;
  const title = `${developer.name} (@${developer.username})`;
  const description = developer.bio || `${developer.name} — ${developer.role} on ${siteName}.`;
  const url = paths.developer(developer.username);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "profile",
      title,
      description,
      url,
      images: [{ url: "/og-default.png", width: 1200, height: 630, alt: siteName }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og-default.png"] },
  };
}

// No <Suspense> here: this segment's loading.js is the boundary. An extra one
// inside the page would sit below not-found.js, and notFound() would escape it
// (React error #419, see not-found.js).
export default async function Page({ params }) {
  const { username } = await params;
  const [loaded, posts] = await Promise.all([loadProfile(username), loadPosts(username)]);
  if (!loaded) notFound();

  const { profile, viewer } = loaded;

  // Person structured data so search engines understand whose profile this is.
  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.name,
    alternateName: `@${profile.username}`,
    jobTitle: profile.role,
    ...(profile.bio ? { description: profile.bio } : {}),
    ...(profile.location ? { homeLocation: profile.location } : {}),
    ...(profile.skills?.length ? { knowsAbout: profile.skills } : {}),
    url: absoluteUrl(paths.developer(profile.username)),
  };

  return (
    <>
      <JsonLd data={personLd} />
      <PublicProfile profile={profile} posts={posts} viewer={viewer} />
    </>
  );
}
