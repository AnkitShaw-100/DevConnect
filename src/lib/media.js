// Post media helpers (Milestone 17). Pure, isomorphic functions shared by the
// upload route (server) and the composer (client): the allowlist of accepted
// image/GIF/video types, per-kind size caps, and storage-path generation. No
// Node- or browser-only APIs beyond crypto.randomUUID (present in both), so this
// file is unit-testable in plain Node without a DB or network.
import { LIMITS } from "./validation.js";

// Accepted image/GIF types -> file extension.
export const ALLOWED_IMAGE_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

// Accepted video types -> file extension (standard web-playable formats).
export const ALLOWED_VIDEO_TYPES = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

// All accepted upload types, merged, for path/extension lookups.
const ALL_TYPES = { ...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES };

// Per-kind size caps.
export const MAX_IMAGE_BYTES = LIMITS.imageBytes; // 5 MB
export const MAX_VIDEO_BYTES = LIMITS.videoBytes; // 50 MB

const mb = (bytes) => `${Math.round(bytes / (1024 * 1024))} MB`;

// "image" | "video" | null for an unknown/disallowed type.
export function mediaKind(type) {
  if (Object.hasOwn(ALLOWED_IMAGE_TYPES, type)) return "image";
  if (Object.hasOwn(ALLOWED_VIDEO_TYPES, type)) return "video";
  return null;
}

export function isAllowedImageType(type) {
  return typeof type === "string" && Object.hasOwn(ALLOWED_IMAGE_TYPES, type);
}

export function isAllowedMediaType(type) {
  return mediaKind(type) !== null;
}

export function extForType(type) {
  return ALL_TYPES[type] ?? null;
}

// The size cap that applies to a given type (image vs video). Null type -> 0.
export function maxBytesForType(type) {
  const kind = mediaKind(type);
  if (kind === "video") return MAX_VIDEO_BYTES;
  if (kind === "image") return MAX_IMAGE_BYTES;
  return 0;
}

// A unique, path-safe object key for a new upload, e.g.
// "posts/3f2b…-9c1a.webp" or "posts/…-….mp4". Random so keys are unguessable
// and never collide; the extension is derived from the (validated) content type.
export function mediaObjectPath(type, { prefix = "posts" } = {}) {
  const ext = extForType(type);
  if (!ext) throw new Error(`Unsupported media type: ${type}`);
  return `${prefix}/${crypto.randomUUID()}.${ext}`;
}

// Validate one picked/received file's type and (per-kind) size. Returns an error
// string (for display) or null when acceptable. `size` is in bytes.
export function checkUploadFile({ type, size } = {}) {
  const kind = mediaKind(type);
  if (!kind) return "Only images (PNG, JPEG, WebP, GIF, AVIF) or videos (MP4, WebM, MOV) are supported.";
  const cap = kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (typeof size === "number" && size > cap) {
    return `Each ${kind} must be under ${mb(cap)}.`;
  }
  return null;
}

// Does a stored media URL point at a video? Our storage paths always carry the
// real extension, so a cheap extension check is reliable for deciding whether a
// post card renders <video> or <img>. (External GIF URLs stay images.)
const VIDEO_EXT = /\.(mp4|webm|mov)(?:$|[?#])/i;
export function isVideoUrl(url) {
  return typeof url === "string" && VIDEO_EXT.test(url);
}
