// Zod schemas — the server-side source of truth for request bodies. Route
// handlers and Server Actions parse untrusted input through these before it
// reaches the database. The client's own lib/validation.js gives instant form
// feedback; the server never trusts it and re-validates here.
import { z } from "zod";
import { LIMITS, POST_TYPES } from "./validation.js";
import { badRequest } from "../server/errors.js";

// Post content type (Milestone 9). Defaults to TEXT when omitted.
const postType = z.enum(POST_TYPES);

const content = (max) =>
  z
    .string({ error: "Required." })
    .trim()
    .max(max, `Must be at most ${max} characters.`);

// An image URL attached to a post. (Real uploads are a later milestone; the
// DB stores URLs as a string array, matching Post.images.) Milestone 14:
// restrict to a safe-scheme allowlist so a stored value can never be a
// script-bearing URL (javascript:, data:text/html, vbscript:, file:, …).
// Allowed: http(s), an app-relative path (/…), a local blob: preview, and a
// data:image/… payload (future inline uploads). Anything else is rejected.
const SAFE_IMAGE_URL = /^(https?:\/\/|blob:|data:image\/|\/)/i;
const imageUrl = z
  .string()
  .min(1, "Required.")
  .max(2048)
  .regex(SAFE_IMAGE_URL, "Unsupported image URL.");

// A profile photo / cover banner URL: either empty (clear it) or a safe-scheme
// URL (uploads return an https Supabase URL). The service maps "" -> null.
const profileImageUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => v === "" || SAFE_IMAGE_URL.test(v), "Unsupported image URL.")
  .default("");

// A poll attached to a new post (Milestone 19): 2–4 non-empty options.
export const pollInput = z.object({
  options: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Options can't be empty.")
        .max(LIMITS.pollOptionLength, `Keep each option under ${LIMITS.pollOptionLength} characters.`)
    )
    .min(LIMITS.minPollOptions, `Add at least ${LIMITS.minPollOptions} options.`)
    .max(LIMITS.maxPollOptions, `A poll can have at most ${LIMITS.maxPollOptions} options.`),
});

export const createPostSchema = z
  .object({
    content: content(LIMITS.postLength).default(""),
    images: z.array(imageUrl).max(LIMITS.maxImages, `At most ${LIMITS.maxImages} images.`).default([]),
    type: postType.default("TEXT"),
    poll: pollInput.optional(),
  })
  // A post needs text, at least one image, or a poll.
  .refine((data) => data.content.length > 0 || data.images.length > 0 || Boolean(data.poll), {
    message: "Write something, add an image, or create a poll.",
    path: ["content"],
  })
  // Images and a poll are mutually exclusive (same as the composer).
  .refine((data) => !(data.poll && data.images.length > 0), {
    message: "A post can have images or a poll, not both.",
    path: ["poll"],
  });

export const updatePostSchema = z.object({
  content: content(LIMITS.postLength).min(1, "Required."),
  type: postType.optional(),
});

// --- Chat / messaging (Milestone 20) ----------------------------------------
// A short opaque id (cuid). Just a shape guard; the service verifies each id
// names a real user and that the caller is allowed to use it.
const id = z.string().trim().min(1, "Required.").max(50, "Invalid id.");

// Posts that were on screen, or the one opened (Milestone 24).
export const impressionsSchema = z.object({
  seen: z.array(id).max(LIMITS.impressionBatch).default([]),
  opened: id.nullish(),
});

// Posts already on screen, left out of the next page of "For you". The feed never
// has more than this to choose from.
export const shownPostsSchema = z.array(id).max(LIMITS.shownPosts).default([]);

// `parentId`: the comment being answered (Milestone 22).
export const createCommentSchema = z.object({
  content: content(LIMITS.commentLength).min(1, "Required."),
  parentId: id.nullish(),
});

export const editCommentSchema = createCommentSchema.pick({ content: true });

export const sendMessageSchema = z.object({
  content: content(LIMITS.messageLength).min(1, "Required."),
});

// Start a conversation with one or more other users. One recipient → a 1:1 DM;
// two or more → a group (optionally titled). The current user is always added
// by the service, never trusted from the client, and must not be in memberIds.
export const createConversationSchema = z.object({
  memberIds: z
    .array(id)
    .min(1, "Pick at least one person.")
    // Total group size includes the creator, so recipients cap one below the max.
    .max(
      LIMITS.maxConversationMembers - 1,
      `A group can have up to ${LIMITS.maxConversationMembers} people.`
    ),
  title: z
    .string()
    .trim()
    .max(LIMITS.groupTitleLength, `Must be at most ${LIMITS.groupTitleLength} characters.`)
    .default(""),
});

// --- Auth (Milestone 7) -----------------------------------------------------
const email = z
  .string({ error: "Required." })
  .trim()
  .min(1, "Required.")
  .max(254, "Email is too long.")
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email.");

const username = z
  .string({ error: "Required." })
  .trim()
  .regex(/^[A-Za-z0-9_.]{3,30}$/, "3–30 characters: letters, numbers, dot or underscore.");

export const loginSchema = z.object({
  email,
  password: z.string({ error: "Required." }).min(1, "Required."),
});

export const registerSchema = z.object({
  name: z.string({ error: "Required." }).trim().min(1, "Required.").max(80, "Name is too long."),
  username,
  email,
  password: z
    .string({ error: "Required." })
    .min(8, "Use at least 8 characters.")
    .max(200, "Password is too long."),
});

// --- Profile & interests (Milestone 8) --------------------------------------
// Editable profile fields. `name` is required; the rest are optional free text
// that default to "". Skills is a scalar list of short tags.
const skill = z
  .string({ error: "Required." })
  .trim()
  .min(1, "Required.")
  .max(LIMITS.skillLength, `Must be at most ${LIMITS.skillLength} characters.`);

export const updateProfileSchema = z.object({
  name: z
    .string({ error: "Required." })
    .trim()
    .min(1, "Required.")
    .max(LIMITS.nameLength, "Name is too long."),
  role: z.string().trim().max(LIMITS.roleLength, `Must be at most ${LIMITS.roleLength} characters.`).default(""),
  bio: z.string().trim().max(LIMITS.bioLength, `Must be at most ${LIMITS.bioLength} characters.`).default(""),
  location: z
    .string()
    .trim()
    .max(LIMITS.locationLength, `Must be at most ${LIMITS.locationLength} characters.`)
    .default(""),
  skills: z
    .array(skill)
    .max(LIMITS.maxSkills, `Up to ${LIMITS.maxSkills} skills.`)
    .default([]),
  image: profileImageUrl,
  bannerImage: profileImageUrl,
});

// A Tag slug: lowercase, starts alphanumeric, may hold . + # _ - (so "next.js",
// "c++", "c#" survive). The service additionally checks each slug names a real
// Tag before storing it, so unknown slugs are dropped, never persisted.
const slug = z
  .string({ error: "Required." })
  .trim()
  .min(1, "Required.")
  .max(60, "Too long.")
  .regex(/^[a-z0-9][a-z0-9.+#_-]*$/, "Invalid tag.");

export const interestsSchema = z.object({
  interests: z
    .array(slug)
    .max(LIMITS.maxInterests, `Up to ${LIMITS.maxInterests} interests.`)
    .default([]),
});

// Parse `data` with `schema`, or throw a 400 AppError carrying field messages.
// Keeps every route handler / action from repeating the same try/catch.
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw badRequest("Invalid input.", flattenIssues(result.error));
  }
  return result.data;
}

function flattenIssues(error) {
  const out = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ?? "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
