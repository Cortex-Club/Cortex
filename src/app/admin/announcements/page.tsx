import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";
import { fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Announcements" };

const DURATIONS = [
  { value: "0", label: "Until I remove it" },
  { value: "24", label: "1 day" },
  { value: "72", label: "3 days" },
  { value: "168", label: "1 week" },
  { value: "336", label: "2 weeks" },
  { value: "720", label: "30 days" },
];
const SHOW_FOR_HELP = "After this it disappears from the notice bar on its own. Visitors can also close it.";

export default async function Announcements() {
  const v = await getViewer();
  if (!v?.perms.has("site.manage")) notFound();
  const rows = await db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  return (
    <div className="stack">
      <h1 className="admin-title">Announcements</h1>
      <details className="how"><summary>How this works</summary><p>A pinned, published announcement appears as a notice bar across the site, until the time you choose runs out. Tick “email” to also send it to every verified user who has not opted out of announcements.</p></details>
      <section className="card">
        <AutoForm url="/api/admin/announcements" submitLabel="Publish announcement" reset initial={{ published: true, showFor: "168" }} successMessage="Announcement created."
          fields={[
            { name: "title", label: "Title", required: true },
            { name: "body", label: "Message", type: "textarea", rows: 4, required: true },
            { name: "showFor", label: "Show on the site for", type: "select", options: DURATIONS, help: SHOW_FOR_HELP },
            { name: "pinned", label: "Pin to the notice bar", type: "checkbox" },
            { name: "published", label: "Published", type: "checkbox" },
            { name: "sendEmail", label: "Also send by email to users (cannot be undone)", type: "checkbox" },
          ]} />
      </section>
      {rows.map((a) => (
        <details key={a.id} className="panel">
          <summary><span><b>{a.title}</b> <span className="muted small">{fmtDate(a.createdAt)}</span> {a.pinned && <span className="chip on">pinned</span>} {!a.published && <span className="chip">hidden</span>} {a.endsAt && (a.endsAt > new Date() ? <span className="chip">until {fmtDate(a.endsAt)}</span> : <span className="chip">ended</span>)} {a.emailed && <span className="chip">emailed</span>}</span></summary>
          <div className="inner stack">
            <AutoForm url={`/api/admin/announcements/${a.id}`} method="PUT" submitLabel="Save" initial={{ title: a.title, body: a.body, pinned: a.pinned, published: a.published, showFor: "keep" }}
              fields={[{ name: "title", label: "Title" }, { name: "body", label: "Message", type: "textarea", rows: 4 },
                { name: "showFor", label: "Show on the site for", type: "select", help: SHOW_FOR_HELP,
                  options: [{ value: "keep", label: a.endsAt ? (a.endsAt > new Date() ? `Keep: until ${fmtDate(a.endsAt)}` : "Keep: ended") : "Keep: until removed" }, ...DURATIONS.map((d) => ({ ...d, label: d.value === "0" ? d.label : `${d.label} from now` }))] }, { name: "pinned", label: "Pinned", type: "checkbox" }, { name: "published", label: "Published", type: "checkbox" }]} />
            <Act url={`/api/admin/announcements/${a.id}`} method="DELETE" confirm="Delete this announcement?" className="btn sm danger">Delete</Act>
          </div>
        </details>
      ))}
    </div>
  );
}
