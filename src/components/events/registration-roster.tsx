"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { confirmDialog } from "@/components/ui/confirm";

type Registration = { id: string; code: string | null; name: string; email: string; status: string; answers: Record<string, string>; createdAt: string };

export function RegistrationRoster({ eventId, count, canManage }: { eventId: string; count: number; canManage: boolean }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Registration[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  async function toggle() {
    if (!open && !items && !busy) {
      setBusy(true);
      try { setItems((await api<{ items: Registration[] }>(`/api/admin/events/${eventId}/registrations`)).items); }
      catch (err) { setError(err instanceof ApiError ? err.message : "Could not load registrations."); }
      finally { setBusy(false); }
    }
    setOpen((value) => !value);
  }

  async function cancel(id: string) {
    if (null === await confirmDialog({ message: "Cancel this registration? A waitlisted attendee may be promoted." })) return;
    setBusyId(id);
    setError("");
    try {
      await api(`/api/admin/events/${eventId}/registrations/${id}/cancel`, { body: {} });
      setItems((await api<{ items: Registration[] }>(`/api/admin/events/${eventId}/registrations`)).items);
    } catch (err) { setError(err instanceof ApiError ? err.message : "Could not cancel this registration."); }
    finally { setBusyId(""); }
  }

  return (
    <section className="event-roster">
      <div className="row between"><button type="button" className="btn sm" aria-expanded={open} onClick={toggle}>{open ? "Hide" : "View"} registrations · {count}</button><a className="link small" href={`/api/admin/events/${eventId}/registrations.csv`}>Download CSV</a></div>
      {open && <div className="event-roster-list">
        {busy && <p className="small muted">Loading registration list…</p>}
        {error && <p className="alert" role="alert">{error}</p>}
        {items?.length === 0 && <p className="small muted">No one has registered yet.</p>}
        {items?.map((r) => <article className="event-roster-row" key={r.id}>
          <div><b>{r.name}</b><div className="small muted">{r.email} · {r.code ?? "awaiting email confirmation"} · {new Date(r.createdAt).toLocaleString()}</div>{Object.entries(r.answers).map(([key, value]) => <div className="small" key={key}>{key}: {value}</div>)}</div>
          <div className="row"><span className={`chip ${r.status === "confirmed" ? "on" : ""}`}>{r.status}</span>{canManage && r.status !== "cancelled" && <button type="button" className="btn sm danger" disabled={busyId === r.id} onClick={() => cancel(r.id)}>{busyId === r.id ? "…" : "Cancel"}</button>}</div>
        </article>)}
      </div>}
    </section>
  );
}
