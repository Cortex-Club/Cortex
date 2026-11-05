import crypto from "node:crypto";

// Server-only helpers. Kept out of utils.ts so client components can import utils without bundling node:crypto.
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ─── Field encryption (AES-256-GCM) ───
// Private columns are stored as "enc:v1:<iv>.<tag>.<ciphertext>" (base64url). Values without the prefix are
// legacy plaintext and pass through untouched until `npm run db:encrypt` rewrites them.
// ponytail: one key, no rotation. Rotation = add "v2" with a second key and re-run the backfill.
const PREFIX = "enc:v1:";
// Fixed key for local development and tests only. Production refuses to run without DATA_ENCRYPTION_KEY.
const DEV_KEY = "Y29ydGV4LWxvY2FsLWRldi1rZXktbm90LWEtc2VjcmV0";
let key: Buffer | undefined;

function fieldKey(): Buffer {
  if (key) return key;
  const raw = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (!raw && process.env.NODE_ENV === "production") throw new Error("DATA_ENCRYPTION_KEY is not set.");
  const k = Buffer.from(raw || DEV_KEY, "base64");
  if (raw && k.length !== 32) throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
  return (key = raw ? k : crypto.createHash("sha256").update(k).digest());
}

export const isEncrypted = (v: string) => v.startsWith(PREFIX);

/** Always encrypts, even text that happens to start with the prefix, so user input can never pose as ciphertext. */
export function encryptField(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", fieldKey(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `${PREFIX}${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${ct.toString("base64url")}`;
}

/** Decrypts a stored value. Throws if it was tampered with or encrypted under another key. */
export function decryptField<T extends string | null | undefined>(stored: T): T {
  if (typeof stored !== "string" || !isEncrypted(stored)) return stored;
  const [iv, tag, ct] = stored.slice(PREFIX.length).split(".");
  const d = crypto.createDecipheriv("aes-256-gcm", fieldKey(), Buffer.from(iv!, "base64url"));
  d.setAuthTag(Buffer.from(tag!, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct!, "base64url")), d.final()]).toString("utf8") as T;
}
