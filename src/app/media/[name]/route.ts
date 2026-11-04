import fs from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { UPLOAD_DIR } from "@/server/routes/me";

export const runtime = "nodejs";
const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const safe = path.basename(name);
  const ext = safe.split(".").pop() ?? "";
  if (!/^[\w-]+\.(png|jpg|webp|gif)$/.test(safe)) return new Response("Not found", { status: 404 });
  try {
    const asset = await db.mediaAsset.findUnique({ where: { filename: safe }, select: { data: true, mime: true } }).catch(() => null);
    if (asset?.data) {
      const mime = Object.values(TYPES).includes(asset.mime) ? asset.mime : TYPES[ext];
      return new Response(new Uint8Array(asset.data), { headers: { "Content-Type": mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
    }
    // Read legacy uploads during rollout; new files are stored durably in the database.
    const data = await fs.readFile(path.join(UPLOAD_DIR, safe));
    return new Response(new Uint8Array(data), { headers: { "Content-Type": TYPES[ext], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
