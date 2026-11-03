import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { db } from "@/lib/db";
import { PageHead } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Events", description: "Talks, workshops and society sessions hosted by the CORTEX AI-focused student community." };
export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const now = new Date();
  const events = await db.event.findMany({ where: { published: true, archived: false, startsAt: { gte: now } }, orderBy: [{ featured: "desc" }, { startsAt: "asc" }], include: { _count: { select: { registrations: { where: { status: "confirmed" } } } } } });
  return <>
    <PageHead kind="events" eyebrow="CORTEX calendar" title="Events" actions={<Link href="/register" className="btn">Create an account</Link>}>Talks, workshops and society sessions. Browse events publicly and register here on the CORTEX website.</PageHead>
    <div className="container" style={{ paddingBottom: 80 }}>
      {events.length ? <div className="grid c3 event-grid">{events.map((event) => <article className="card event-card" key={event.id} style={{ "--event-accent": event.accentColor } as CSSProperties}>
        {event.coverImage && <Link href={`/events/${event.slug}`} className="event-cover"><Image src={event.coverImage} alt={`${event.title} poster`} width={760} height={428} /></Link>}
        <div className="meta"><span className="chip on">{event.category}</span>{event.featured && <span className="chip">Featured</span>}</div>
        <h2><Link href={`/events/${event.slug}`}>{event.title}</Link></h2>
        <time className="muted small" dateTime={event.startsAt.toISOString()}>{new Intl.DateTimeFormat("en-IN", { timeZone: event.timezone, dateStyle: "full", timeStyle: "short" }).format(event.startsAt)} · {event.timezone}</time>
        <p className="muted">{event.summary}</p>
        {event.showAttendeeCount && <span className="small muted">{event._count.registrations} confirmed attendees</span>}
        <Link className="btn primary" href={`/events/${event.slug}`}>{event.buttonLabel} <span aria-hidden="true">→</span></Link>
      </article>)}</div> : <div className="empty">There are no upcoming public events right now. Check back soon.</div>}
    </div>
  </>;
}
