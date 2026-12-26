// Supabase Storage uploader (Milestone 17). SERVER-ONLY: it uses the
// service-role key, which must never reach the browser. Uploads go through this
// module from an authenticated route handler, so the storage credential lives
// only on the server and the client never holds an upload token.
//
// We talk to Supabase Storage's REST API directly (no SDK) to keep the
// dependency footprint small. The bucket "post-media" must exist and be public
// (read) — see doc/deployment.md for the one-time setup SQL.
import { mediaObjectPath } from "../lib/media.js";

const BUCKET = "post-media";

// The privileged server key: either a new-style secret key (sb_secret_…) or a
// legacy service_role JWT — both work here and both are server-only.
function secretKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = secretKey();
  if (!url || !key) {
    throw new Error(
      "Media storage is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env."
    );
  }
  return { url, key };
}

// True when the storage env is present. The route uses this to return a clean
// "not configured" message instead of attempting an upload that would 500.
export function storageConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && secretKey());
}

// Upload bytes to the post-media bucket and return the public URL.
// `bytes` is an ArrayBuffer/Uint8Array/Buffer; `contentType` is a validated MIME.
export async function uploadPostMedia(bytes, contentType) {
  const { url, key } = config();
  const path = mediaObjectPath(contentType); // posts/<uuid>.<ext>
  const endpoint = `${url}/storage/v1/object/${BUCKET}/${path}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      // The Storage gateway needs apikey to route and Authorization to auth;
      // send both so legacy service_role JWTs and new sb_secret_ keys both work.
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": contentType,
      "cache-control": "max-age=31536000, immutable",
      // Random path, so a collision would be a bug; never overwrite silently.
      "x-upsert": "false",
    },
    body: bytes,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Storage upload failed (${res.status}). ${detail}`.trim());
  }

  // Public bucket -> stable, CDN-served URL. (The SAFE_IMAGE_URL allowlist in
  // schemas.js accepts https:, so this persists cleanly on Post.images.)
  return `${url}/storage/v1/object/public/${BUCKET}/${path}`;
}
