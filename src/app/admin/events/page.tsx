import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtWhen } from "./fields";

export const metadata: Metadata = { title: "Events" };
export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const viewer = await getViewer();
  if (!viewer?.perms.has("event.manage") && !viewer?.perms.has("event.registrations.view")) notFound();
  const canManage = viewer.perms.has("event.manage");
  const rows = await db.event.findMany({ where: { archived: false }, orderBy: [{ startsAt: "desc" }], include: { _count: { select: { registrations: true } } } });
  const now = Date.now();

  return (
    <div className="stack">
      <header className="app-head row between">
        <div>
          <h1>Events</h1>
          <p>Publish events, run registration and keep the photos afterwards. Everything happens on the CORTEX website.</p>
        </div>
        {canManage && <Link href="/admin/events/new" className="btn primary sm">New event</Link>}
      </header>
      {!rows.length ? <div className="empty">No events yet.</div> : (
        <div className="table-wrap">
          <table className="rows">
            <thead><tr><th>Event</th><th>Date</th><th className="num">Registrations</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td><Link href={`/admin/events/${e.id}`} className="row-link"><b>{e.title}</b><span className="muted small">{e.category}</span></Link></td>
                  <td className="muted small nowrap">{fmtWhen(e.startsAt, e.timezone)}</td>
                  <td className="num">{e._count.registrations}</td>
                  <td>
                    <span className={`chip ${e.published && e.startsAt.getTime() >= now ? "on" : ""}`}>{!e.published ? "Draft" : e.startsAt.getTime() < now ? "Past" : e.registrationOpen ? "Open" : "Published"}</span>
                    {e.featured && <span className="muted small"> · Featured</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
