import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";

type EventLite = { slug: string; title: string; summary: string; category: string; startsAt: Date; timezone: string };
const part = (d: Date, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, ...o }).format(d);

/** One line of the editorial event calendar: the date set large, title and summary, then time. */
export function EventRow({ e, extra }: { e: EventLite; extra?: string }) {
  return (
    <Link href={`/events/${e.slug}`} className="event-row">
      <span className="event-date"><b>{part(e.startsAt, e.timezone, { day: "2-digit" })}</b><span>{part(e.startsAt, e.timezone, { month: "short" })}</span></span>
      <span className="event-main">
        <span className="chip on">{e.category}</span>
        <span className="event-title">{e.title}</span>
        <span className="muted small">{e.summary}</span>
        {extra && <span className="label-mono">{extra}</span>}
      </span>
      <span className="event-when mono small">{part(e.startsAt, e.timezone, { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>
      <ArrowUpRight className="event-arrow" size={22} aria-hidden="true" />
    </Link>
  );
}
