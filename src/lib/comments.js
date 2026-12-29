// Comments arrive as one flat list, oldest first, each naming the comment it
// answers. They are shown two levels deep: a top-level comment, then everything
// said below it in time order. A reply to a reply carries `replyTo`, whom it
// answers, instead of another step to the right.
//
// A deleted comment keeps its place only while something below it needs it.
export function buildThreads(comments) {
  const byId = new Map(comments.map((comment) => [comment.id, comment]));
  const rootOf = (comment) => {
    let current = comment;
    const seen = new Set(); // never loop, whatever the data says
    while (byId.has(current.parentId) && !seen.has(current.id)) {
      seen.add(current.id);
      current = byId.get(current.parentId);
    }
    return current;
  };

  const threads = new Map();
  for (const comment of comments) {
    if (rootOf(comment) === comment) threads.set(comment.id, { ...comment, replies: [] });
  }
  for (const comment of comments) {
    const root = rootOf(comment);
    if (root === comment || comment.deleted) continue;
    const parent = byId.get(comment.parentId);
    threads.get(root.id)?.replies.push({
      ...comment,
      replyTo: parent === root ? null : (parent.author?.username ?? null),
    });
  }
  return [...threads.values()].filter((thread) => !thread.deleted || thread.replies.length > 0);
}

// Deleted placeholders don't count as comments.
export const countComments = (comments) => comments.filter((comment) => !comment.deleted).length;
