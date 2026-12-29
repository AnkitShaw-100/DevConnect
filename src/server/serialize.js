// Turn Prisma rows into the plain JSON the API returns. Keeping this in one
// place means every endpoint returns the same post/comment shape.
//
// Posts must be fetched with this include so the fields below exist:
//   include: {
//     author: true,
//     tags: true,
//     _count: { select: { likes: true, comments: true } },
//     likes:     { where: { userId: viewerId }, select: { type: true } },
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

// `reactions`: how many of each type, e.g. { LIKE: 3 } (see serializePosts).
export function serializePost(post, reactions = {}) {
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
    reactions,
    viewerReaction: post.likes?.[0]?.type ?? null,
    bookmarkedByViewer: (post.bookmarks?.length ?? 0) > 0,
  };
}

// A deleted comment that still has replies is only a placeholder: who wrote it
// and what it said are not sent.
export function serializeComment(comment, { reactions = {}, viewerReaction = null } = {}) {
  const deleted = Boolean(comment.deletedAt);
  return {
    id: comment.id,
    parentId: comment.parentId ?? null,
    deleted,
    content: deleted ? "" : comment.content,
    createdAt: comment.createdAt.toISOString(),
    author: deleted ? null : serializeUser(comment.author),
    reactions: deleted ? {} : reactions,
    viewerReaction: deleted ? null : viewerReaction,
  };
}

// --- Chat / messaging (Milestone 20) ----------------------------------------
// A single message. `mine` lets the UI align/own a message without leaking ids;
// pass the viewer's id. Fetch with `include: { sender: true }`.
export function serializeMessage(message, viewerId) {
  return {
    id: message.id,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    author: serializeUser(message.sender),
    mine: message.senderId === viewerId,
  };
}

// A conversation for the inbox and thread header. The service computes
// `unreadCount` (messages from others after the viewer's lastReadAt). Fetch
// with members (+ user) and the most recent message (+ sender). `title` is the
// group's title (or its members' names), or the other person's name for a DM.
export function serializeConversation(conversation, viewerId, { unreadCount = 0 } = {}) {
  const members = conversation.members.map((m) => serializeUser(m.user));
  const others = conversation.members
    .filter((m) => m.userId !== viewerId)
    .map((m) => serializeUser(m.user));
  const last = conversation.messages?.[0];
  return {
    id: conversation.id,
    isGroup: conversation.isGroup,
    title: conversation.isGroup
      ? conversation.title || others.map((u) => u.name).join(", ") || "Group"
      : (others[0]?.name ?? "Conversation"),
    updatedAt: conversation.updatedAt.toISOString(),
    members,
    others,
    lastMessage: last ? serializeMessage(last, viewerId) : null,
    unreadCount,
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
    commentId: n.commentId ?? null,
    post: n.post ? { id: n.post.id, excerpt: n.post.content.slice(0, 100) } : null,
  };
}
