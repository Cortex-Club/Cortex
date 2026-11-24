import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { AutoForm } from "@/components/ui/auto-form";
import { Act } from "@/components/ui/act";
import { RegistrationRoster } from "@/components/events/registration-roster";
import { eventFields, eventInitial, fmtWhen } from "../fields";

export const metadata: Metadata = { title: "Edit event" };
export const dynamic = "force-dynamic";

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer?.perms.has("event.manage") && !viewer?.perms.has("event.registrations.view")) notFound();
  const e = await db.event.findFirst({ where: { id: (await params).id, archived: false }, include: { _count: { select: { registrations: true } } } });
  if (!e) notFound();
  const canManage = viewer.perms.has("event.manage");

  return (
    <div className="stack">
      <header className="app-head">
        <Link href="/admin/events" className="back-link">← Events</Link>
        <div className="row between">
          <h1>{e.title}</h1>
          <div className="row">
            <a className="btn sm" href={`/events/${e.slug}`} target="_blank" rel="noreferrer">Open public page ↗</a>
            {canManage && <Act url={`/api/admin/events/${e.id}/archive`} confirm="Archive this event? Its attendee records are kept." className="btn sm danger" redirect="/admin/events">Archive</Act>}
          </div>
        </div>
        <p>{fmtWhen(e.startsAt, e.timezone)} · {e.category} · <span className={`chip ${e.published ? "on" : ""}`}>{e.published ? "Published" : "Draft"}</span></p>
      </header>
      {canManage && <AutoForm columns sticky url={`/api/admin/events/${e.id}`} method="PUT" submitLabel="Save changes" fields={eventFields} initial={eventInitial(e)} />}
      {viewer.perms.has("event.registrations.view") && (
        <section className="stack">
          <h2 className="form-section">Registrations</h2>
          <RegistrationRoster eventId={e.id} count={e._count.registrations} canManage={viewer.perms.has("event.registrations.manage")} />
        </section>
      )}
    </div>
  );
}
