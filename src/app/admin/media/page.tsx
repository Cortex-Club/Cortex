import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { MediaUploader } from "./uploader";
import { fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Media" };

export default async function Media() {
  const v = await getViewer();
  if (!v?.perms.has("site.manage")) notFound();
  const rows = await db.mediaAsset.findMany({ orderBy: { createdAt: "desc" }, take: 100, select: { id: true, filename: true, originalName: true, size: true, alt: true, createdAt: true } });
  return (
    <div className="stack">
      <h1 className="admin-title">Media</h1>
      <p className="muted small">Images uploaded by members and administrators (avatars, covers, team photos). Copy a URL to use it in leadership entries or articles.</p>
      <MediaUploader />
      <div className="grid c4">
        {rows.map((m) => (
          <figure key={m.id} className="card" style={{ margin: 0, padding: 12 }}>
            <Image src={`/media/${m.filename}`} alt={m.alt ?? m.originalName} width={640} height={640} sizes="(max-width: 700px) 100vw, 28vw" style={{ width: "100%", height: "auto", aspectRatio: "1", objectFit: "cover" }} />
            <figcaption className="small" style={{ marginTop: 8 }}>
              <div className="mono" title={`/media/${m.filename}`} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", userSelect: "all", cursor: "text" }}>/media/{m.filename}</div>
              <div className="muted" style={{ margin: "2px 0 8px" }}>{(m.size / 1024).toFixed(0)} KB · {fmtDate(m.createdAt)}</div>
              <Act url={`/api/admin/media/${m.id}`} method="DELETE" confirm="Delete this file? Pages using it will show a broken image." className="btn sm danger">Delete</Act>
            </figcaption>
          </figure>
        ))}
        {rows.length === 0 && <div className="empty" style={{ gridColumn: "1 / -1" }}>No uploads yet.</div>}
      </div>
    </div>
  );
}
