import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";
import { fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Announcements" };

export default async function Announcements() {
  const v = await getViewer();
  if (!v?.perms.has("site.manage")) notFound();
  const rows = await db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  return (
    <div className="stack">
      <h1 className="admin-title">Announcements</h1>
      <details className="how"><summary>How this works</summary><p>A pinned, published announcement appears as a notice bar across the site. Tick “email” to also send it to every verified user who has not opted out of announcements.</p></details>
      <section className="card">
        <AutoForm url="/api/admin/announcements" submitLabel="Publish announcement" reset initial={{ published: true }} successMessage="Announcement created."
          fields={[
            { name: "title", label: "Title", required: true },
            { name: "body", label: "Message", type: "textarea", rows: 4, required: true },
            { name: "pinned", label: "Pin to the notice bar", type: "checkbox" },
            { name: "published", label: "Published", type: "checkbox" },
            { name: "sendEmail", label: "Also send by email to users (cannot be undone)", type: "checkbox" },
          ]} />
      </section>
      {rows.map((a) => (
        <details key={a.id} className="panel">
          <summary><span><b>{a.title}</b> <span className="muted small">{fmtDate(a.createdAt)}</span> {a.pinned && <span className="chip on">pinned</span>} {!a.published && <span className="chip">hidden</span>} {a.emailed && <span className="chip">emailed</span>}</span></summary>
          <div className="inner stack">
            <AutoForm url={`/api/admin/announcements/${a.id}`} method="PUT" submitLabel="Save" initial={{ title: a.title, body: a.body, pinned: a.pinned, published: a.published }}
              fields={[{ name: "title", label: "Title" }, { name: "body", label: "Message", type: "textarea", rows: 4 }, { name: "pinned", label: "Pinned", type: "checkbox" }, { name: "published", label: "Published", type: "checkbox" }]} />
            <Act url={`/api/admin/announcements/${a.id}`} method="DELETE" confirm="Delete this announcement?" className="btn sm danger">Delete</Act>
          </div>
        </details>
      ))}
    </div>
  );
}
