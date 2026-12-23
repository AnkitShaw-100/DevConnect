// Zod schemas — the server-side source of truth for request bodies. Route
// handlers and Server Actions parse untrusted input through these before it
// reaches the database. The client's own lib/validation.js gives instant form
// feedback; the server never trusts it and re-validates here.
import { z } from "zod";
import { LIMITS } from "./validation.js";
import { badRequest } from "../server/errors.js";

const content = (max) =>
  z
    .string({ error: "Required." })
    .trim()
    .max(max, `Must be at most ${max} characters.`);

// An image URL attached to a post. (Real uploads are a later milestone; the
// DB stores URLs as a string array, matching Post.images.)
const imageUrl = z.string().min(1, "Required.").max(2048);

export const createPostSchema = z
  .object({
    content: content(LIMITS.postLength).default(""),
    images: z.array(imageUrl).max(LIMITS.maxImages, `At most ${LIMITS.maxImages} images.`).default([]),
  })
  // A post needs text or at least one image.
  .refine((data) => data.content.length > 0 || data.images.length > 0, {
    message: "Write something or add an image.",
    path: ["content"],
  });

export const updatePostSchema = z.object({
  content: content(LIMITS.postLength).min(1, "Required."),
});

export const createCommentSchema = z.object({
  content: content(LIMITS.commentLength).min(1, "Required."),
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
