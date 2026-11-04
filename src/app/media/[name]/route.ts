import fs from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { IMAGE_MIME, UPLOAD_DIR } from "@/server/media";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const safe = path.basename(name);
  const ext = safe.split(".").pop() ?? "";
  if (!/^[\w-]+\.(png|jpg|webp|gif)$/.test(safe)) return new Response("Not found", { status: 404 });
  try {
    const asset = await db.mediaAsset.findUnique({ where: { filename: safe }, select: { data: true, mime: true } }).catch(() => null);
    if (asset?.data) {
      const mime = Object.values(IMAGE_MIME).includes(asset.mime) ? asset.mime : IMAGE_MIME[ext];
      return new Response(new Uint8Array(asset.data), { headers: { "Content-Type": mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
    }
    // Read legacy uploads during rollout; new files are stored durably in the database.
    const data = await fs.readFile(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, safe));
    return new Response(new Uint8Array(data), { headers: { "Content-Type": IMAGE_MIME[ext], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
