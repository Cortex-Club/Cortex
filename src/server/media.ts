import path from "node:path";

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
