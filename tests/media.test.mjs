import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  isAllowedImageType,
  isAllowedMediaType,
  mediaKind,
  maxBytesForType,
  extForType,
  mediaObjectPath,
  checkUploadFile,
  isVideoUrl,
} from "../src/lib/media.js";

test("image and video allowlists classify by kind", () => {
  for (const type of Object.keys(ALLOWED_IMAGE_TYPES)) {
    assert.equal(mediaKind(type), "image", type);
    assert.equal(isAllowedImageType(type), true, type);
    assert.equal(isAllowedMediaType(type), true, type);
  }
  for (const type of Object.keys(ALLOWED_VIDEO_TYPES)) {
    assert.equal(mediaKind(type), "video", type);
    assert.equal(isAllowedImageType(type), false, type);
    assert.equal(isAllowedMediaType(type), true, type);
  }
  assert.equal(mediaKind("application/pdf"), null);
  assert.equal(isAllowedMediaType("application/pdf"), false);
  assert.equal(mediaKind(undefined), null);
});

test("extForType maps known image and video types, rejects others", () => {
  assert.equal(extForType("image/jpeg"), "jpg");
  assert.equal(extForType("image/gif"), "gif");
  assert.equal(extForType("video/mp4"), "mp4");
  assert.equal(extForType("video/webm"), "webm");
  assert.equal(extForType("video/quicktime"), "mov");
  assert.equal(extForType("image/tiff"), null);
});

test("per-kind size caps: 5 MB images, 50 MB video", () => {
  assert.equal(maxBytesForType("image/png"), MAX_IMAGE_BYTES);
  assert.equal(maxBytesForType("video/mp4"), MAX_VIDEO_BYTES);
  assert.equal(maxBytesForType("text/plain"), 0);
  assert.ok(MAX_VIDEO_BYTES > MAX_IMAGE_BYTES);
});

test("mediaObjectPath is unique, prefixed and correctly extensioned", () => {
  const a = mediaObjectPath("image/png");
  const b = mediaObjectPath("image/png");
  assert.match(a, /^posts\/[0-9a-f-]{36}\.png$/);
  assert.notEqual(a, b, "paths must be unique");
  assert.match(mediaObjectPath("video/mp4"), /^posts\/[0-9a-f-]{36}\.mp4$/);
  assert.throws(() => mediaObjectPath("application/zip"), /Unsupported media type/);
});

test("checkUploadFile flags bad type and per-kind oversize", () => {
  assert.equal(checkUploadFile({ type: "image/png", size: 1024 }), null);
  assert.equal(checkUploadFile({ type: "video/mp4", size: 1024 }), null);
  assert.match(checkUploadFile({ type: "application/pdf", size: 1 }), /supported/i);
  assert.match(checkUploadFile({ type: "image/png", size: MAX_IMAGE_BYTES + 1 }), /under/i);
  // A video just over the image cap is still fine (its cap is higher)…
  assert.equal(checkUploadFile({ type: "video/mp4", size: MAX_IMAGE_BYTES + 1 }), null);
  // …but over the video cap it fails.
  assert.match(checkUploadFile({ type: "video/mp4", size: MAX_VIDEO_BYTES + 1 }), /under/i);
});

test("isVideoUrl detects video by extension, including with query strings", () => {
  assert.equal(isVideoUrl("https://x.supabase.co/.../posts/abc.mp4"), true);
  assert.equal(isVideoUrl("https://x/clip.webm?token=1"), true);
  assert.equal(isVideoUrl("https://x/movie.mov#t=2"), true);
  assert.equal(isVideoUrl("https://x/pic.png"), false);
  assert.equal(isVideoUrl("https://media.giphy.com/media/abc/giphy.gif"), false);
  assert.equal(isVideoUrl(undefined), false);
});
