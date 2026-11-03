"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";

type EventPreview = { slug: string; title: string; category: string; summary: string; coverImage: string | null; startsAt: string; timezone: string; featured: boolean; buttonLabel: string };

function eventTime(value: string, timezone: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function EventPopup({ items }: { items: EventPreview[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="btn sm event-popup-trigger" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">Upcoming events</button>
      <dialog ref={dialog} className="event-dialog" aria-labelledby="event-dialog-title">
        <div className="event-dialog-head"><div><span className="eyebrow">CORTEX calendar</span><h2 id="event-dialog-title">Upcoming events</h2></div><button type="button" className="icon-btn" aria-label="Close upcoming events" onClick={() => dialog.current?.close()}>×</button></div>
        <div className="event-dialog-list">
          {items.length ? items.map((event) => (
            <article className="event-dialog-card" key={event.slug}>
              {event.coverImage && <Image src={event.coverImage} alt={`${event.title} poster`} width={600} height={338} />}
              <div><span className="chip on">{event.category}</span><h3>{event.title}</h3><p className="small muted">{eventTime(event.startsAt, event.timezone)}</p><p className="small">{event.summary}</p><Link className="link" href={`/events/${event.slug}`} onClick={() => dialog.current?.close()}>{event.buttonLabel} →</Link></div>
            </article>
          )) : <div className="empty">No events have been announced yet. Check back soon.</div>}
        </div>
        <div className="event-dialog-foot"><Link className="link" href="/events" onClick={() => dialog.current?.close()}>Open the full events page →</Link><button type="button" className="btn sm" onClick={() => dialog.current?.close()}>Close</button></div>
      </dialog>
    </>
  );
}
