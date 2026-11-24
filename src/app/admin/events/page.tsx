import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";
import { Act } from "@/components/ui/act";
import { RegistrationRoster } from "@/components/events/registration-roster";

export const metadata: Metadata = { title: "Events" };
export const dynamic = "force-dynamic";

const fields: FieldDef[] = [
  { name: "title", label: "Event title", required: true },
  { name: "slug", label: "URL slug", help: "Leave blank to derive it from the title." },
  { name: "category", label: "Event type / label", required: true, placeholder: "Workshop, talk, meetup…" },
  { name: "summary", label: "Card summary", type: "textarea", rows: 2, required: true, full: true },
  { name: "description", label: "Full description", type: "textarea", rows: 5, required: true, full: true },
  { name: "coverImage", label: "Event poster / cover", type: "image", help: "Upload a CORTEX event graphic (PNG, JPEG, WebP or GIF; 3 MB max)." },
  { name: "photos", label: "Memories: photos from the event", type: "images", full: true, help: "Add photos after the event. They appear as its folder on the homepage and on /memories. Up to 60." },
  { name: "startsAt", label: "Start date and time", type: "datetime-local", timezoneField: "timezone", required: true },
  { name: "endsAt", label: "End date and time", type: "datetime-local", timezoneField: "timezone" },
  { name: "timezone", label: "Event timezone", required: true, placeholder: "Asia/Kolkata", help: "Choose the event timezone before entering its date and time." },
  { name: "venue", label: "Venue / room", help: "For an online-only event, leave blank and add a meeting link." },
  { name: "meetingUrl", label: "Online meeting URL", type: "url", help: "HTTPS only. Shown only to confirmed attendees (on the event page and in their confirmation email)." },
  { name: "agenda", label: "Agenda items", type: "list", full: true, help: "Comma-separated; each item appears in order." },
  { name: "capacity", label: "Seat capacity", type: "number", help: "Leave blank for unlimited registration." },
  { name: "registrationOpensAt", label: "Registration opens", type: "datetime-local", timezoneField: "timezone" },
  { name: "registrationClosesAt", label: "Registration closes", type: "datetime-local", timezoneField: "timezone" },
  { name: "registrationQuestions", label: "Custom registration questions", type: "textarea", rows: 4, full: true, help: "One question per line, up to 10. Add an asterisk (*) at the end to require an answer." },
  { name: "registrationOpen", label: "Accept website registrations", type: "checkbox" },
  { name: "allowWaitlist", label: "Allow a waitlist when capacity is reached", type: "checkbox" },
  { name: "published", label: "Publish on the public Events page", type: "checkbox" },
  { name: "featured", label: "Feature this event on the homepage", type: "checkbox" },
  { name: "showAttendeeCount", label: "Show confirmed attendee count publicly", type: "checkbox" },
  { name: "buttonLabel", label: "Registration button text", required: true },
  { name: "accentColor", label: "Event accent colour (hex)", required: true, help: "Use a hex colour such as #D6002F." },
];

function toInitial(e: {
  title: string; slug: string; category: string; summary: string; description: string; coverImage: string | null; photos: string; startsAt: Date; endsAt: Date | null; timezone: string; venue: string | null; meetingUrl: string | null; agenda: string; registrationFields: string; capacity: number | null; registrationOpensAt: Date | null; registrationClosesAt: Date | null; registrationOpen: boolean; allowWaitlist: boolean; published: boolean; featured: boolean; showAttendeeCount: boolean; buttonLabel: string; accentColor: string;
}) {
  return { ...e, photos: parseJson<string[]>(e.photos, []), agenda: parseJson<string[]>(e.agenda, []), registrationQuestions: parseJson<{ label: string }[]>(e.registrationFields, []).map((q) => `${q.label}${(q as { required?: boolean }).required ? " *" : ""}`).join("\n") };
}

export default async function AdminEventsPage() {
  const viewer = await getViewer();
  if (!viewer?.perms.has("event.manage") && !viewer?.perms.has("event.registrations.view")) notFound();
  const canManage = viewer.perms.has("event.manage");
  const canViewRegistrations = viewer.perms.has("event.registrations.view");
  const rows = await db.event.findMany({ where: { archived: false }, orderBy: [{ startsAt: "desc" }], include: { _count: { select: { registrations: true } } } });

  return (
    <div className="stack">
      <h1 className="admin-title">Events</h1>
      <p className="muted small">Publish events, add artwork, control registration windows and capacity, and collect attendee details here. Registration and waitlisting happen on the CORTEX website; no external form is used.</p>
      {canManage && <details className="panel create" open={rows.length === 0}><summary>Create an event</summary><div className="inner"><AutoForm columns url="/api/admin/events" reset submitLabel="Create event" successMessage="Event created." fields={fields} initial={{ category: "Event", timezone: "Asia/Kolkata", registrationOpen: true, allowWaitlist: true, published: false, featured: false, showAttendeeCount: false, buttonLabel: "Register for event", accentColor: "#D6002F" }} /></div></details>}
      {!rows.length && <div className="empty">No events yet.</div>}
      {rows.map((e) => (
        <details className="panel" key={e.id}>
          <summary><span><b>{e.title}</b> <span className="muted small">· {new Intl.DateTimeFormat("en-IN", { timeZone: e.timezone, dateStyle: "medium", timeStyle: "short" }).format(e.startsAt)} · {e._count.registrations} registration{e._count.registrations === 1 ? "" : "s"}</span> {e.published && <span className="chip on">published</span>} {!e.registrationOpen && <span className="chip">registration closed</span>} {e.featured && <span className="chip">featured</span>}</span></summary>
          <div className="inner stack">
            <div className="row"><a className="link" href={`/events/${e.slug}`} target="_blank" rel="noreferrer">Open public event page ↗</a>{canManage && <Act url={`/api/admin/events/${e.id}/archive`} confirm="Archive this event? Its attendee records will be retained." className="btn sm danger">Archive event</Act>}</div>
            {canManage && <AutoForm columns url={`/api/admin/events/${e.id}`} method="PUT" submitLabel="Save event changes" fields={fields} initial={toInitial(e)} successMessage="Event updated." />}
            {canViewRegistrations && <RegistrationRoster eventId={e.id} count={e._count.registrations} canManage={viewer.perms.has("event.registrations.manage")} />}
          </div>
        </details>
      ))}
    </div>
  );
}
