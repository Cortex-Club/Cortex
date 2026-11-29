import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, getViewer } from "@/lib/auth";
import { parseJson } from "@/lib/utils";
import { EventRegistrationForm } from "@/components/events/event-registration-form";
import { PageHead } from "@/components/ui/page-head";
import { JsonLd, ORG, abs } from "@/components/seo/json-ld";

export const dynamic = "force-dynamic";

type Question = { key: string; label: string; required: boolean };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const event = await db.event.findFirst({ where: { slug, published: true, archived: false }, select: { title: true, summary: true } });
  return event ? { title: event.title, description: event.summary } : { title: "Event" };
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, viewer] = await Promise.all([params, getViewer()]);
  const event = await db.event.findFirst({ where: { slug, published: true, archived: false }, include: { _count: { select: { registrations: { where: { status: "confirmed" } } } } } });
  if (!event) notFound();
  const questions = parseJson<Question[]>(event.registrationFields, []);
  const now = new Date();
  const beforeStart = event.startsAt > now;
  const registrationWindowOpen = event.registrationOpen && beforeStart && (!event.registrationOpensAt || event.registrationOpensAt <= now) && (!event.registrationClosesAt || event.registrationClosesAt > now);
  const hasCapacity = event.capacity === null || event._count.registrations < event.capacity;
  const canRegister = registrationWindowOpen && (hasCapacity || event.allowWaitlist);
  const existing = viewer ? await db.eventRegistration.findFirst({ where: { eventId: event.id, userId: viewer.id }, select: { status: true, code: true } }) : null;

  // The meeting link is only for confirmed attendees, so the online location points at this page instead.
  const page = abs(`/events/${event.slug}`);
  const places = [...(event.venue ? [{ "@type": "Place", name: event.venue, address: event.venue }] : []), ...(event.meetingUrl ? [{ "@type": "VirtualLocation", url: page }] : [])];
  return <>
    <JsonLd data={{
      "@type": "Event", name: event.title, description: event.summary, url: page,
      startDate: event.startsAt.toISOString(), ...(event.endsAt && { endDate: event.endsAt.toISOString() }),
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: `https://schema.org/${event.venue && event.meetingUrl ? "Mixed" : event.meetingUrl ? "Online" : "Offline"}EventAttendanceMode`,
      location: places.length === 1 ? places[0] : places.length ? places : { "@type": "Place", name: "Dronacharya College of Engineering", address: "Gurugram, Haryana, India" },
      image: event.coverImage ? abs(event.coverImage) : abs("/opengraph-image"),
      organizer: { "@type": "Organization", "@id": ORG["@id"], name: ORG.name, url: ORG.url },
      ...(canRegister && { offers: { "@type": "Offer", price: 0, priceCurrency: "INR", availability: `https://schema.org/${hasCapacity ? "InStock" : "SoldOut"}`, url: page } }),
    }} />
    <PageHead crumbs={[["Events", "/events"]]} eyebrow={`${event.category} · CORTEX events`} title={event.title} actions={<Link href="/events" className="btn">All upcoming events</Link>}>{event.summary}</PageHead>
    <div className="container event-detail" style={{ paddingBottom: 80, "--event-accent": event.accentColor } as CSSProperties}>
      <div className="event-main">
        {event.coverImage && <div className="event-detail-cover"><Image src={event.coverImage} alt={`${event.title} poster`} width={1200} height={675} priority /></div>}
        <div className="event-description"><h2>About this event</h2>{event.description.split(/\n{2,}/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>
        {event.agenda && parseJson<string[]>(event.agenda, []).length > 0 && <section className="event-agenda"><h2>Agenda</h2><ol>{parseJson<string[]>(event.agenda, []).map((item, i) => <li key={`${i}-${item}`}>{item}</li>)}</ol></section>}
      </div>
      <aside className="event-aside card">
        <span className="kind">{event.category}</span>
        <h2>Event details</h2>
        <p><b>Starts</b><br /><time dateTime={event.startsAt.toISOString()}>{new Intl.DateTimeFormat("en-IN", { timeZone: event.timezone, dateStyle: "full", timeStyle: "short" }).format(event.startsAt)}</time><br /><span className="small muted">{event.timezone}</span></p>
        {event.endsAt && <p><b>Ends</b><br /><time dateTime={event.endsAt.toISOString()}>{new Intl.DateTimeFormat("en-IN", { timeZone: event.timezone, dateStyle: "medium", timeStyle: "short" }).format(event.endsAt)}</time></p>}
        {event.venue && <p><b>Venue</b><br />{event.venue}</p>}
        {event.meetingUrl && (existing?.status === "confirmed" || can(viewer, "event.manage")
          ? <p><b>Online access</b><br /><a className="link" href={event.meetingUrl} rel="noreferrer">Open meeting link ↗</a></p>
          : <p><b>Online access</b><br /><span className="small muted">The meeting link appears here and in your confirmation email once your place is confirmed.</span></p>)}
        {event.showAttendeeCount && <p className="small muted">{event._count.registrations} confirmed attendees{event.capacity ? ` · ${event.capacity} seats` : ""}</p>}
        <hr />
        {existing && existing.status !== "cancelled" && existing.status !== "pending" ? <div className="alert ok">You’re already {existing.status === "waitlisted" ? "on the waitlist" : "registered"}. Reference: <strong className="mono">{existing.code}</strong></div> : canRegister ? <>
          <h2 id="registration">Register on CORTEX</h2>
          {event.capacity !== null && !hasCapacity && <p className="small muted">The event is full. You can join the waitlist.</p>}
          <EventRegistrationForm slug={event.slug} questions={questions} buttonLabel={event.buttonLabel} name={viewer?.name ?? ""} email={viewer?.email ?? ""} signedIn={!!viewer} verifiedAccount={!!viewer?.emailVerified && !viewer.suspended} />
          {!viewer && <p className="small muted">Registration is open to visitors. <Link className="link" href="/register">Create a Learner account</Link> and Community membership are separate. Membership applications open during audition rounds; <Link className="link" href="/join">view membership details</Link>.</p>}
        </> : !beforeStart ? <p className="small muted">{(event.endsAt ?? event.startsAt) <= now ? "This event has ended. Thank you to everyone who came." : "This event is under way; registration has closed."}</p>
          : <p className="alert">{!event.registrationOpen || (event.registrationClosesAt && event.registrationClosesAt <= now) ? "Registration is closed." : "This event is full."}</p>}
      </aside>
    </div>
  </>;
}
