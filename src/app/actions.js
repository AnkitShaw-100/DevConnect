"use server";

// Server Actions — the mutation API callable straight from components (they
// run as POST requests). Every export here is reachable by a direct request,
// so each one re-resolves the current user (auth) and the services re-validate
// input and enforce ownership. Thin wrappers: the real work is in the services.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { shownPostsSchema } from "@/lib/schemas";
import { getCurrentUser } from "@/server/current-user";
import { toClientError } from "@/server/errors";
import { RL, enforce, ipFromHeaders } from "@/server/rate-limit";
import { paths } from "@/lib/paths";
import * as posts from "@/server/services/posts";
import * as comments from "@/server/services/comments";
import * as likes from "@/server/services/likes";
import * as follows from "@/server/services/follows";
import * as bookmarks from "@/server/services/bookmarks";
import { listFollowingFeed, listPersonalizedFeed } from "@/server/services/feed";
import { votePoll } from "@/server/services/polls";
import { sendMessage, markRead, createConversation } from "@/server/services/chat";
import { markAllRead } from "@/server/services/notifications";
import { registerUser, updateProfile, setInterests } from "@/server/services/users";

// Run a mutation, refresh the affected routes, and return a plain result the
// client can branch on: { ok: true, data } or { ok: false, error }. Every
// mutation is rate limited per user (Milestone 14) at this single choke point;
// `rule` picks the bucket (default: the general write bucket).
async function run(mutate, revalidate = [paths.home], rule = RL.write) {
  try {
    const user = await getCurrentUser();
    await enforce(rule, `u:${user.id}`);
    const data = await mutate(user);
    for (const path of revalidate) revalidatePath(path);
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toClientError(error).body.error };
  }
}

// Registration has no current user yet, so it bypasses run() (which resolves
// one). The service re-validates input and enforces uniqueness on the server;
// here we rate limit per IP to blunt automated sign-up abuse.
export async function registerAction(input) {
  try {
    await enforce(RL.auth, `ip:${ipFromHeaders(await headers())}`);
    const data = await registerUser(input);
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toClientError(error).body.error };
  }
}

// --- Profile & interests (Milestone 8) --------------------------------------
export async function updateProfileAction(input) {
  return run((user) => updateProfile(user.id, input), [paths.profile, paths.home]);
}

export async function setInterestsAction(slugs) {
  return run((user) => setInterests(user.id, slugs), [paths.profile, paths.onboarding]);
}

export async function createPostAction(input) {
  return run((user) => posts.createPost(user, input), [paths.home, paths.profile], RL.post);
}

// Feed pages (Milestone 11), read-only, so it bypasses run()'s revalidate.
// "Following" continues from `offset`; "For you" leaves out the posts in `shown`.
export async function loadMoreFeedAction(offset, tab, shown) {
  try {
    const user = await getCurrentUser();
    const data =
      tab === "following"
        ? await listFollowingFeed(user, { offset })
        : await listPersonalizedFeed(user, { shown: shownPostsSchema.parse(shown) });
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toClientError(error).body.error };
  }
}

export async function updatePostAction(id, input) {
  return run((user) => posts.updatePost(user, id, input));
}

export async function deletePostAction(id) {
  return run((user) => posts.deletePost(user, id), [paths.home, paths.profile]);
}

export async function addCommentAction(postId, input) {
  return run((user) => comments.addComment(user, postId, input), [paths.home], RL.comment);
}

export async function likeCommentAction(commentId) {
  return run((user) => comments.likeComment(user, commentId), []);
}

export async function unlikeCommentAction(commentId) {
  return run((user) => comments.unlikeComment(user, commentId), []);
}

export async function editCommentAction(commentId, input) {
  return run((user) => comments.editComment(user, commentId, input), [], RL.comment);
}

export async function deleteCommentAction(commentId) {
  return run((user) => comments.deleteComment(user, commentId));
}

export async function likePostAction(postId) {
  return run((user) => likes.likePost(user, postId));
}

export async function unlikePostAction(postId) {
  return run((user) => likes.unlikePost(user, postId));
}

export async function bookmarkPostAction(postId) {
  return run((user) => bookmarks.bookmarkPost(user, postId), [paths.home, paths.bookmarks]);
}

export async function unbookmarkPostAction(postId) {
  return run((user) => bookmarks.unbookmarkPost(user, postId), [paths.home, paths.bookmarks]);
}

export async function followAction(username) {
  return run((user) => follows.followUser(user, username), [paths.explore, paths.developer(username)]);
}

export async function unfollowAction(username) {
  return run((user) => follows.unfollowUser(user, username), [paths.explore, paths.developer(username)]);
}

// Polls (Milestone 19): cast a vote on a poll. The service enforces that the
// option belongs to the poll and that a user votes at most once.
export async function votePollAction(pollId, optionId) {
  return run((user) => votePoll(user, pollId, optionId), [paths.home, paths.profile]);
}

// Chat / messaging (Milestone 20). Mutations re-resolve the user, re-validate,
// and enforce membership in the service. Reads (inbox/thread polling) are GET
// route handlers, not actions.
// The open chat keeps itself up to date, so these don't re-render the page: that
// made every message wait for the whole inbox to load again.
export async function sendMessageAction(conversationId, input) {
  return run((user) => sendMessage(user, conversationId, input), [], RL.message);
}

export async function markConversationReadAction(conversationId) {
  return run((user) => markRead(user, conversationId), []);
}

export async function createConversationAction(input) {
  return run((user) => createConversation(user, input), [paths.messages]);
}

// Notifications (Milestone 12): the user opened their notifications, so mark
// them read, up to the newest one they were shown. Revalidates nothing: the open
// page keeps highlighting what was new, and the badges refetch themselves.
export async function markNotificationsSeenAction(upTo) {
  return run((user) => markAllRead(user, { upTo }), []);
}
