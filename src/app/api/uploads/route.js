// /api/uploads — post media upload (Milestone 17).
// POST multipart/form-data with a single "file" field. Signed-in only and
// rate-limited; the file is validated (type + size) server-side, then stored in
// Supabase Storage. Returns { url } — the public URL to put on Post.images.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { badRequest } from "@/server/errors";
import { checkUploadFile, maxBytesForType } from "@/lib/media";
import { uploadPostMedia, storageConfigured } from "@/server/storage";

export const POST = handle(async (request) => {
  const user = await getCurrentUser(); // throws 401 when logged out
  await enforceRequest(RL.upload, request, user);

  if (!storageConfigured()) {
    throw badRequest("Media uploads aren't configured yet.");
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    throw badRequest("No file was uploaded.");
  }

  // Validate against the shared allowlist/size cap before reading the bytes.
  const problem = checkUploadFile({ type: file.type, size: file.size });
  if (problem) throw badRequest(problem);

  const bytes = Buffer.from(await file.arrayBuffer());
  // file.size can be spoofed/absent on some clients; enforce on the real bytes
  // using the per-kind cap (5 MB images, 50 MB video).
  const cap = maxBytesForType(file.type);
  if (bytes.byteLength > cap) {
    throw badRequest(`Each file must be under ${Math.round(cap / (1024 * 1024))} MB.`);
  }

  const url = await uploadPostMedia(bytes, file.type);
  return json({ url }, { status: 201 });
});
