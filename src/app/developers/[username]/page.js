import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DeveloperProfilePage } from "@/components/pages/developer-profile-page";
import { PublicProfile } from "@/components/profile/public-profile";
import { JsonLd } from "@/components/shared/json-ld";
import { getAllDevelopers, getDeveloper, parseUsernameParam } from "@/lib/developers";
import { absoluteUrl, siteName } from "@/lib/site";
import { paths } from "@/lib/paths";
import { getOptionalUser } from "@/server/current-user";
import { listByAuthor } from "@/server/services/posts";
import { getPublicProfile } from "@/server/services/users";

export function generateStaticParams() {
  return getAllDevelopers().map(({ username }) => ({ username }));
}

const loadViewer = cache(getOptionalUser);

// Whose profile to show. Logged-out visitors get the sample profile for the
// sample developers, like the rest of the logged-out site; everyone else comes
// from the database. Cached per request: the metadata and the page both ask.
const loadProfile = cache(async (param) => {
  await connection();
  const username = parseUsernameParam(param); // from the URL: validate before use
  if (!username) return null;

  const viewer = await loadViewer();
  const sample = getDeveloper(username);
  if (!viewer && sample) return { sample };

  const profile = await getPublicProfile(viewer, username);
  if (profile) return { profile, viewer };
  return sample ? { sample } : null;
});

// Their posts, asked for at the same time as the profile. Not needed for the
// sample profiles a logged-out visitor gets.
async function loadPosts(param) {
  await connection();
  const username = parseUsernameParam(param);
  if (!username) return [];
  const viewer = await loadViewer();
  if (!viewer && getDeveloper(username)) return [];
  return listByAuthor(viewer, username);
}

// Per-profile SEO (Milestone 13): a real title, blurb and canonical for each
// developer, so a shared profile link unfurls with that person's details. The
// OG image stays the branded site default.
export async function generateMetadata({ params }) {
  const { username } = await params;
  const loaded = await loadProfile(username);
  if (!loaded) return { title: "Developer not found" };

  const developer = loaded.profile ?? loaded.sample;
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

  const { profile, viewer, sample } = loaded;
  const developer = profile ?? sample;

  // Person structured data so search engines understand whose profile this is.
  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: developer.name,
    alternateName: `@${developer.username}`,
    jobTitle: developer.role,
    ...(developer.bio ? { description: developer.bio } : {}),
    ...(developer.location ? { homeLocation: developer.location } : {}),
    ...(developer.skills?.length ? { knowsAbout: developer.skills } : {}),
    url: absoluteUrl(paths.developer(developer.username)),
  };

  return (
    <>
      <JsonLd data={personLd} />
      {profile ? (
        <PublicProfile
          profile={profile}
          posts={posts}
          viewer={viewer}
        />
      ) : (
        <DeveloperProfilePage username={sample.username} />
      )}
    </>
  );
}
