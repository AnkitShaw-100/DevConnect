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
