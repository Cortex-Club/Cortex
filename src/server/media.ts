import fs from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { oauthStubEnabled } from "@/lib/oauth";
import { appUrl } from "@/lib/utils";

// Image upload helpers shared by POST /api/me/upload and the GET /media/[name] route.

/** Legacy local upload folder; new uploads are stored in the database (MediaAsset.data). */
export const UPLOAD_DIR = path.join(process.cwd(), "storage", "uploads");

export const IMAGE_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

const MAGIC: [string, number[]][] = [
  ["png", [0x89, 0x50, 0x4e, 0x47]],
  ["jpg", [0xff, 0xd8, 0xff]],
  ["gif", [0x47, 0x49, 0x46, 0x38]],
];

/** Identify an image by its file signature (never trust the extension or client MIME type). */
export function sniffImage(buf: Buffer): { ext: string; mime: string } | null {
  for (const [ext, sig] of MAGIC) if (sig.every((b, i) => buf[i] === b)) return { ext, mime: IMAGE_MIME[ext] };
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return { ext: "webp", mime: IMAGE_MIME.webp };
  return null;
}

/** Save an already-sniffed image and return its file name (served at /media/<name>). */
export async function storeImage(buf: Buffer, kind: { ext: string; mime: string }, meta: { originalName: string; uploaderId: string; alt?: string }) {
  const name = `${randomToken(12)}.${kind.ext}`;
  const asset = { filename: name, originalName: meta.originalName.slice(0, 120), mime: kind.mime, size: buf.length, uploaderId: meta.uploaderId, alt: meta.alt?.slice(0, 200) };
  try {
    await db.mediaAsset.create({ data: { ...asset, data: new Uint8Array(buf) } });
  } catch (error) {
    // Vercel's filesystem is per-instance and ephemeral: a disk fallback there "succeeds" and then the image
    // disappears. Fail loudly instead; the fix is applying the durable_uploads migration.
    if (process.env.VERCEL) {
      console.error("[upload] database storage failed", error);
      throw new HttpError(503, "Image storage is temporarily unavailable. Please try again later.");
    }
    // Local/self-hosted: keep uploads usable before the additive media column is migrated.
    await fs.mkdir(/*turbopackIgnore: true*/ UPLOAD_DIR, { recursive: true });
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, name), buf);
    await db.mediaAsset.create({ data: asset });
  }
  return name;
}

// Only the providers' own avatar hosts: the URL comes from their API, but never fetch an arbitrary address.
const AVATAR_HOSTS = [/^avatars\.githubusercontent\.com$/, /^lh\d\.googleusercontent\.com$/];

/**
 * Copy a Google/GitHub profile photo into our own media store, so pages never hot-link a third party.
 * Best effort: any failure returns null and sign-in carries on without a photo.
 */
export async function importAvatar(userId: string, url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const u = new URL(url);
    // The e2e stub serves its fake photo from this same local app.
    const testStub = oauthStubEnabled() && u.origin === new URL(appUrl()).origin && u.pathname === "/api/test/oauth/avatar.png";
    if (!testStub && (u.protocol !== "https:" || !AVATAR_HOSTS.some((h) => h.test(u.hostname)))) return null;
    const res = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 3 * 1024 * 1024) return null;
    const kind = sniffImage(buf);
    if (!kind) return null;
    return `/media/${await storeImage(buf, kind, { originalName: "profile-photo", uploaderId: userId, alt: "Profile photo" })}`;
  } catch {
    return null;
  }
}
