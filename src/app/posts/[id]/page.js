import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DbPostCard } from "@/components/feed/db/db-post-card";
import { ReportOpened } from "@/components/feed/db/impressions";
import { PostCard } from "@/components/feed/post-card";
import { JsonLd } from "@/components/shared/json-ld";
import { PageHeader } from "@/components/shared/page-header";
import { getSamplePost } from "@/lib/developers";
import { isVideoUrl } from "@/lib/media";
import { paths } from "@/lib/paths";
import { absoluteUrl, siteName } from "@/lib/site";
import { excerpt, parsePostId } from "@/lib/validation";
import { getOptionalUser } from "@/server/current-user";
import { listComments } from "@/server/services/comments";
import { getPost } from "@/server/services/posts";

// One post on its own page, with its whole thread (Milestone 21). A public read:
// anyone with the link can open it, and doing anything prompts sign-up. As on
// profiles, logged-out visitors get the sample version of the sample posts.
// Cached per request: the metadata and the page both ask.
const loadPost = cache(async (param) => {
  await connection();
  const id = parsePostId(param); // from the URL: validate before use
  if (!id) return null;

  const viewer = await getOptionalUser();
  const sample = getSamplePost(id);
  if (!viewer && sample) return { sample };

  try {
    const [post, comments] = await Promise.all([getPost(viewer, id), listComments(id, viewer)]);
    return { post, comments, viewer };
  } catch (error) {
    if (error?.status === 404) return sample ? { sample } : null;
    throw error;
  }
});

export async function generateMetadata({ params }) {
  const { id } = await params;
  const loaded = await loadPost(id);
  if (!loaded) return { title: "Post not found" };

  const post = loaded.post ?? loaded.sample;
  const text = excerpt(post.content, 160);
  const title = text ? `${post.author.name}: “${excerpt(text, 60)}”` : `Post by ${post.author.name}`;
  const description = text || `A post by ${post.author.name} on ${siteName}.`;
  const url = paths.post(post.id);
  const picture = loaded.post?.images.find((src) => !isVideoUrl(src));
  const images = picture
    ? [{ url: picture, alt: `Shared by ${post.author.name}` }]
    : [{ url: "/og-default.png", width: 1200, height: 630, alt: siteName }];

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", title, description, url, images },
    twitter: { card: "summary_large_image", title, description, images: images.map((i) => i.url) },
  };
}

// The post as structured data, so search results can show it as a discussion.
function postingLd(post) {
  const url = absoluteUrl(paths.post(post.id));
  return {
    "@context": "https://schema.org",
    "@type": "DiscussionForumPosting",
    url,
    mainEntityOfPage: url,
    ...(post.content ? { text: post.content } : {}),
    datePublished: post.createdAt,
    author: {
      "@type": "Person",
      name: post.author.name,
      url: absoluteUrl(paths.developer(post.author.username)),
    },
    commentCount: post.counts.comments,
    interactionStatistic: {
      "@type": "InteractionCounter",
      interactionType: "https://schema.org/LikeAction",
      userInteractionCount: post.counts.likes,
    },
  };
}

// No <Suspense> here: this segment's loading.js is the boundary (see not-found.js).
export default async function Page({ params }) {
  const { id } = await params;
  const loaded = await loadPost(id);
  if (!loaded) notFound();

  const { post, comments, viewer, sample } = loaded;
  return (
    <div>
      <PageHeader title="Post" back />
      {post ? (
        <>
          <JsonLd data={postingLd(post)} />
          <DbPostCard post={post} viewerUsername={viewer?.username} thread={comments} />
          {viewer && viewer.username !== post.author.username && <ReportOpened postId={post.id} />}
        </>
      ) : (
        <PostCard post={sample} detail />
      )}
    </div>
  );
}
