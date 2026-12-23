// Password hashing with Node's built-in scrypt — no external dependency and no
// native build step (bcrypt/argon2 both need one). scrypt is a memory-hard KDF
// recommended for password storage.
//
// Stored format: "scrypt:<saltHex>:<hashHex>". The salt is random per password,
// so two identical passwords hash differently. Verification is constant-time.
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

export async function hashPassword(password) {
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("Password must be a non-empty string.");
  }
  const salt = randomBytes(SALT_BYTES).toString("hex");
  const derived = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

// Returns true only if `password` matches `stored`. Never throws on bad input;
// a malformed or missing hash just fails to verify.
export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const [scheme, salt, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hashHex) return false;

  let expected;
  try {
    expected = Buffer.from(hashHex, "hex");
  } catch {
    return false;
  }
  const derived = await scrypt(password, salt, KEY_LENGTH);
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(expected, derived);
}
