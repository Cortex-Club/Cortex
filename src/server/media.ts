import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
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

/**
 * Re-encode an image without its metadata. Phone photos carry EXIF (GPS position, time, device) and editors add
 * XMP; /media is public, so a profile photo taken at home could give the address away. The pixels are turned
 * upright first, since dropping EXIF also drops the orientation flag. Same format out as in; animation kept.
 * A file that does not decode is refused. The pixel cap stops decompression bombs (a small file, a huge canvas).
 */
export async function stripMetadata(buf: Buffer, ext: string): Promise<Buffer> {
  try {
    const { pages = 1 } = await sharp(buf).metadata(); // header only; no pixels decoded yet
    if (pages > 200) throw new Error("too many frames");
    const img = sharp(buf, { animated: true, limitInputPixels: 25_000_000 }).autoOrient();
    const out = ext === "jpg" ? img.jpeg({ quality: 90, mozjpeg: true }) : ext === "png" ? img.png() : ext === "webp" ? img.webp({ quality: 90 }) : img.gif();
    return await out.toBuffer(); // sharp writes no metadata unless asked (keepMetadata/withMetadata)
  } catch {
    throw new HttpError(415, "That image could not be read. Try saving it again as PNG or JPEG.");
  }
}

const MAX_STORED = 4 * 1024 * 1024;

/** Save an already-sniffed image without its metadata and return its file name (served at /media/<name>). */
export async function storeImage(raw: Buffer, kind: { ext: string; mime: string }, meta: { originalName: string; uploaderId: string; alt?: string }) {
  const buf = await stripMetadata(raw, kind.ext);
  // Re-encoding can grow a file (a tiny, highly compressed PNG or GIF can decode to a huge canvas), so the size
  // limit applies to what is stored, not only to what was sent. The account quota is checked on the sent size,
  // so it can overshoot by at most this cap once. ponytail: check the quota on the stored size if that matters.
  if (buf.length > MAX_STORED) throw new HttpError(413, "That image is too large once processed. Try a smaller image.");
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
const AVATAR_HOSTS = [/^avatars\.githubusercontent\.com$/, /^[a-z0-9-]+\.googleusercontent\.com$/];
const AVATAR_MAX = 2 * 1024 * 1024;

/**
 * The URL to download a provider photo from, or null when it is not on an allow-listed https host. Asks for a
 * 256px copy: Google's default is 96px, GitHub's can be the full original.
 */
export function avatarSource(url: string): URL | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port || !AVATAR_HOSTS.some((h) => h.test(u.hostname))) return null;
  if (u.hostname === "avatars.githubusercontent.com") u.searchParams.set("s", "256");
  else u.pathname = u.pathname.replace(/=s\d+(-c)?$/, "=s256-c");
  return u;
}

/** Read at most `max` bytes of a response body; null if it is longer. */
async function readCapped(res: Response, max: number): Promise<Buffer | null> {
  if (Number(res.headers.get("content-length") ?? 0) > max) return null;
  const reader = res.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/**
 * Copy a Google/GitHub profile photo into our own media store, so pages never hot-link a third party.
 * Best effort: any failure returns null and sign-in carries on without a photo.
 */
export async function importAvatar(userId: string, url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    // The e2e stub serves its fake photo from this same local app.
    const testStub = oauthStubEnabled() && parsed.origin === new URL(appUrl()).origin && parsed.pathname === "/api/test/oauth/avatar.png";
    const u = testStub ? parsed : avatarSource(url);
    if (!u) return null;
    // No redirects: a hop could lead anywhere, including our own network.
    const res = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(5_000), headers: { accept: "image/*" } });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) return null;
    const buf = await readCapped(res, AVATAR_MAX);
    if (!buf?.length) return null;
    const kind = sniffImage(buf); // PNG/JPEG/WebP/GIF by signature only: never SVG or anything scriptable
    if (!kind) return null;
    return `/media/${await storeImage(buf, kind, { originalName: "profile-photo", uploaderId: userId, alt: "Profile photo" })}`;
  } catch {
    return null;
  }
}

/** Where stored content still shows /media/<filename> (empty when nowhere): photos, covers, articles, comments, events, site settings. */
export async function mediaInUse(filename: string): Promise<string[]> {
  const ref = `/media/${filename}`;
  const has = { contains: ref };
  const counts = await Promise.all([
    db.profile.count({ where: { avatarUrl: ref } }),
    db.post.count({ where: { OR: [{ coverUrl: ref }, { content: has }] } }),
    db.postRevision.count({ where: { content: has } }),
    db.comment.count({ where: { body: has } }),
    db.announcement.count({ where: { body: has } }),
    db.event.count({ where: { OR: [{ coverImage: ref }, { photos: has }] } }),
    db.leadershipEntry.count({ where: { photoUrl: ref } }),
    db.siteSetting.count({ where: { value: has } }),
  ]);
  const places = ["profile photos", "articles", "article history", "comments", "announcements", "events", "the team page", "homepage settings"];
  return places.filter((_, i) => counts[i] > 0);
}

/**
 * Delete an uploaded image (database row and any legacy disk copy) once nothing shows it. Only files uploaded by
 * one of `uploaderIds`, so pointing your own photo at someone else's image and then removing it deletes nothing.
 */
export async function deleteUnusedMedia(url: string | null | undefined, uploaderIds: string[]) {
  const name = url?.match(/^\/media\/([\w-]+\.(?:png|jpg|webp|gif))$/)?.[1];
  if (!name || (await mediaInUse(name)).length) return;
  const { count } = await db.mediaAsset.deleteMany({ where: { filename: name, uploaderId: { in: uploaderIds } } });
  if (count) await fs.rm(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, name), { force: true });
}
