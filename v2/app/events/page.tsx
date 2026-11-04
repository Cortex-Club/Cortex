import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import { PageHead } from "~/components/ui/page-head";
import { EventRow } from "~/components/ui/event-row";
import { Reveal } from "~/components/motion/reveal";

export const metadata: Metadata = { title: "Events", description: "Talks, workshops and society sessions hosted by the CORTEX AI-focused student community." };
export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const now = new Date();
  const [viewer, events] = await Promise.all([
    getViewer(),
    db.event.findMany({ where: { published: true, archived: false, startsAt: { gte: now } }, orderBy: [{ featured: "desc" }, { startsAt: "asc" }], include: { _count: { select: { registrations: { where: { status: "confirmed" } } } } } }),
  ]);
  return <>
    <PageHead kind="events" title="Events" actions={viewer ? undefined : <Link href="/register" className="btn">Create an account</Link>}>Talks, workshops and society sessions. Browse publicly and register right here.</PageHead>
    <div className="container" style={{ paddingBottom: 80 }}>
      {events.length ? (
        <ol className="event-list">
          {events.map((e, i) => (
            <Reveal as="li" key={e.id} delay={i * 0.04}>
              <EventRow e={e} extra={e.showAttendeeCount ? `${e._count.registrations} confirmed attendees` : e.featured ? "Featured" : undefined} />
            </Reveal>
          ))}
        </ol>
      ) : <div className="empty">There are no upcoming public events right now. Check back soon.</div>}
    </div>
  </>;
}
