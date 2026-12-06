import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarBlank, MapPin, Users } from "@phosphor-icons/react/dist/ssr";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import { PageHead } from "@/components/ui/page-head";
import { EventRow, seatsLeft } from "@/components/ui/event-row";
import { Reveal } from "@/components/motion/reveal";

export const metadata: Metadata = { title: "Events", description: "AI workshops, hackathons, talks and sessions by CORTEX, the AI society of Dronacharya College of Engineering, Gurugram." };
export const dynamic = "force-dynamic";

const fmt = (d: Date, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, ...o }).format(d);
const DAY = 86_400_000;

export default async function EventsPage() {
  const now = new Date();
  const [viewer, rows, past] = await Promise.all([
    getViewer(),
    db.event.findMany({ where: { published: true, archived: false, startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, include: { _count: { select: { registrations: { where: { status: "confirmed" } } } } } }),
    // Recent past events, so their pages stay linked from the site (not only from the sitemap).
    db.event.findMany({ where: { published: true, archived: false, startsAt: { lt: now } }, orderBy: { startsAt: "desc" }, take: 12, select: { id: true, slug: true, title: true, summary: true, category: true, startsAt: true, timezone: true, venue: true } }),
  ]);
  const events = rows.map((e) => ({ ...e, taken: e._count.registrations }));
  // The soonest featured event leads the page; failing that, simply the next one.
  const next = events.find((e) => e.featured) ?? events[0];
  const rest = events.filter((e) => e !== next);
  const months = new Map<string, typeof rest>();
  for (const e of rest) {
    const key = fmt(e.startsAt, e.timezone, { month: "long", year: "numeric" });
    months.set(key, [...(months.get(key) ?? []), e]);
  }
  const inDays = next ? Math.ceil((next.startsAt.getTime() - now.getTime()) / DAY) : 0;
  const left = next ? seatsLeft(next) : null;

  return <>
    <PageHead kind="events" eyebrow="Calendar" title="Events"
      actions={viewer ? undefined : <Link href="/register" className="btn">Create an account</Link>}>
      Talks, workshops and society sessions. Browse publicly and register right here.
    </PageHead>
    <div className="container" style={{ paddingBottom: 80 }}>
      {next ? <>
        <Reveal>
          <article className="ev-next">
            <div className="ev-next-date" aria-hidden="true">
              <span className="ev-next-wd">{fmt(next.startsAt, next.timezone, { weekday: "short" })}</span>
              <b>{fmt(next.startsAt, next.timezone, { day: "2-digit" })}</b>
              <span>{fmt(next.startsAt, next.timezone, { month: "short" })}</span>
            </div>
            <div className="ev-next-body">
              <p className="ev-next-kicker">{inDays <= 0 ? "Happening today" : inDays === 1 ? "Tomorrow" : `In ${inDays} days`} · {next.category}</p>
              <h2 className="ev-next-title"><Link href={`/events/${next.slug}`} className="ev-next-link">{next.title}</Link></h2>
              <p className="ev-next-sum">{next.summary}</p>
              <ul className="ev-next-facts">
                <li><CalendarBlank size={16} aria-hidden="true" />{fmt(next.startsAt, next.timezone, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</li>
                {next.venue && <li><MapPin size={16} aria-hidden="true" />{next.venue}</li>}
                {left !== null && <li><Users size={16} aria-hidden="true" />{left ? `${left} of ${next.capacity} seats left` : "Full, join the waitlist"}</li>}
              </ul>
              {left !== null && next.capacity ? <div className="ev-seats-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (next.taken / next.capacity) * 100)}%` }} /></div> : null}
            </div>
            <span className="btn primary ev-next-cta">{next.registrationOpen ? next.buttonLabel : "View details"} <ArrowRight size={16} aria-hidden="true" /></span>
          </article>
        </Reveal>
        {[...months].map(([month, list]) => (
          <section key={month} className="ev-month" aria-label={month}>
            <h2 className="ev-month-head"><span>{month}</span><span className="ev-month-n">{list.length} {list.length === 1 ? "event" : "events"}</span></h2>
            <ol className="event-list">
              {list.map((e, i) => (
                <Reveal as="li" key={e.id} delay={Math.min(i, 6) * 0.04}>
                  <EventRow e={e} extra={e.showAttendeeCount && e.taken > 0 ? `${e.taken} confirmed ${e.taken === 1 ? "attendee" : "attendees"}` : undefined} />
                </Reveal>
              ))}
            </ol>
          </section>
        ))}
      </> : <div className="empty">There are no upcoming public events right now. Check back soon.</div>}
      {past.length > 0 && (
        <section className="ev-month" aria-label="Past events">
          <h2 className="ev-month-head"><span>Past events</span><Link href="/memories" className="ev-month-n link">Photos in Memories</Link></h2>
          <ol className="event-list">{past.map((e) => <li key={e.id}><EventRow e={e} /></li>)}</ol>
        </section>
      )}
    </div>
  </>;
}
