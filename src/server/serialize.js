// Turn Prisma rows into the plain JSON the API returns. Keeping this in one
// place means every endpoint returns the same post/comment shape.
//
// Posts must be fetched with this include so the fields below exist:
//   include: {
//     author: true,
//     tags: true,
//     _count: { select: { likes: true, comments: true } },
//     likes:     { where: { userId: viewerId }, select: { userId: true } },
//     bookmarks: { where: { userId: viewerId }, select: { userId: true } },
//   }

export function serializeUser(user) {
  return {
    username: user.username,
    name: user.name,
    role: user.role,
    avatarColor: user.avatarColor,
    // Uploaded photo (null -> UserAvatar shows the initial-letter fallback).
    image: user.image ?? null,
  };
}

// A poll on a post (Milestone 19). Fetch with the Poll include in
// posts.postInclude. `votedOptionId` is the viewer's choice, or null if they
// haven't voted (or aren't signed in).
export function serializePoll(poll) {
  return {
    id: poll.id,
    options: poll.options.map((option) => ({
      id: option.id,
      text: option.text,
      votes: option._count?.votes ?? 0,
    })),
    totalVotes: poll._count?.votes ?? 0,
    votedOptionId: poll.votes?.[0]?.optionId ?? null,
  };
}

export function serializePost(post) {
  return {
    id: post.id,
    content: post.content,
    images: post.images,
    type: post.type,
    createdAt: post.createdAt.toISOString(),
    author: serializeUser(post.author),
    poll: post.poll ? serializePoll(post.poll) : null,
    tags: post.tags.map((tag) => tag.label),
    counts: {
      likes: post._count?.likes ?? 0,
      comments: post._count?.comments ?? 0,
    },
    // `likes`/`bookmarks` are included filtered to the viewer, so a non-empty
    // array means the viewer liked / bookmarked this post.
    likedByViewer: (post.likes?.length ?? 0) > 0,
    bookmarkedByViewer: (post.bookmarks?.length ?? 0) > 0,
  };
}

export function serializeComment(comment) {
  return {
    id: comment.id,
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
    author: serializeUser(comment.author),
  };
}

// A notification for the list UI. `actor` is who triggered it; `post` (a short
// excerpt) is present for LIKE/COMMENT, null for FOLLOW. Fetch with
// `include: { actor: true, post: { select: { id: true, content: true } } }`.
export function serializeNotification(n) {
  return {
    id: n.id,
    type: n.type,
    read: n.read,
    createdAt: n.createdAt.toISOString(),
    actor: serializeUser(n.actor),
    post: n.post ? { id: n.post.id, excerpt: n.post.content.slice(0, 100) } : null,
  };
}
