import Link from "next/link";
import { ArrowUpRight, MapPin } from "@phosphor-icons/react/dist/ssr";

type EventLite = { slug: string; title: string; summary: string; category: string; startsAt: Date; timezone: string; venue?: string | null; capacity?: number | null; taken?: number };
const part = (d: Date, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, ...o }).format(d);

/** Seats left, or null when the event has no cap. */
export const seatsLeft = (e: EventLite) => (e.capacity ? Math.max(0, e.capacity - (e.taken ?? 0)) : null);

/** One line of the editorial event calendar: the date set large, title and summary, then time, place and seats. */
export function EventRow({ e, extra }: { e: EventLite; extra?: string }) {
  const left = seatsLeft(e);
  return (
    <Link href={`/events/${e.slug}`} className="event-row">
      <span className="event-date"><b>{part(e.startsAt, e.timezone, { day: "2-digit" })}</b><span>{part(e.startsAt, e.timezone, { month: "short" })}</span></span>
      <span className="event-main">
        <span className="chip on">{e.category}</span>
        <span className="event-title">{e.title}</span>
        <span className="muted small">{e.summary}</span>
        {extra && <span className="label-mono">{extra}</span>}
      </span>
      <span className="event-when mono small">
        <span>{part(e.startsAt, e.timezone, { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>
        {e.venue && <span className="event-venue"><MapPin size={13} aria-hidden="true" />{e.venue}</span>}
        {left !== null && <span className={left <= 10 ? "event-seats low" : "event-seats"}>{left ? `${left} seats left` : "Full · waitlist"}</span>}
      </span>
      <ArrowUpRight className="event-arrow" size={22} aria-hidden="true" />
    </Link>
  );
}
