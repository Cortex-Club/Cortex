/**
 * One-time (and safe to re-run) removal of photo metadata from images uploaded before uploads were cleaned.
 * Phone photos carry EXIF with the GPS position where they were taken, and /media is public. New uploads are
 * already stripped on the way in (storeImage); this re-encodes the older ones the same way. File names stay the
 * same, so every page and link keeps working. Images without metadata are left untouched.
 *
 *   npm run db:strip-metadata                          # local database, report only
 *   npm run db:strip-metadata -- --apply               # local database, rewrite
 *   npm run db:strip-metadata:production               # production, report only
 *   npm run db:strip-metadata:production -- --apply    # production, rewrite
 */
import sharp from "sharp";
import { db } from "../src/lib/db";
import { stripMetadata } from "../src/server/media";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const apply = process.argv.includes("--apply");

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/").hostname;
  console.log(`${apply ? "Rewriting" : "Checking (no changes; add --apply to rewrite)"} images on ${["localhost", "127.0.0.1", "::1"].includes(host) ? "the local database" : host}`);
  // One row at a time: the image bytes are the bulk of the table.
  const ids = await db.mediaAsset.findMany({ where: { data: { not: null } }, select: { id: true }, orderBy: { createdAt: "asc" } });
  let found = 0, gps = 0, done = 0, failed = 0;
  for (const { id } of ids) {
    const a = await db.mediaAsset.findUniqueOrThrow({ where: { id }, select: { id: true, filename: true, mime: true, data: true } });
    const ext = EXT[a.mime];
    if (!a.data || !ext) continue;
    const buf = Buffer.from(a.data);
    const m = await sharp(buf).metadata().catch(() => null);
    if (!m || !(m.exif || m.xmp || m.iptc)) continue;
    found++;
    // The GPS block is EXIF tag 0x8825, written big- or little-endian. A byte match can rarely misfire, hence "likely".
    const hasGps = !!m.exif && (m.exif.includes(Buffer.from([0x88, 0x25])) || m.exif.includes(Buffer.from([0x25, 0x88])));
    if (hasGps) gps++;
    console.log(`  ${a.filename}: ${[m.exif && "EXIF", m.xmp && "XMP", m.iptc && "IPTC"].filter(Boolean).join(" + ")}${hasGps ? " (likely location)" : ""}`);
    if (!apply) continue;
    try {
      const clean = await stripMetadata(buf, ext);
      await db.mediaAsset.update({ where: { id: a.id }, data: { data: new Uint8Array(clean), size: clean.length } });
      done++;
    } catch (e) {
      failed++;
      console.error(`  could not clean ${a.filename}: ${(e as Error).message}`);
    }
  }
  console.log(`${ids.length} images checked, ${found} with metadata (${gps} likely with location)${apply ? `, ${done} cleaned, ${failed} failed` : ""}.`);
  if (failed) process.exitCode = 1;
}

main().finally(() => db.$disconnect());
