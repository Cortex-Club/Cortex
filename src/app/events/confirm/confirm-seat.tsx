"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/api-client";

type Done = { status: string; code: string; event: { title: string; slug: string } };

// Confirms only on an explicit click, so link-preview bots in someone's inbox cannot take a seat for them.
export function ConfirmSeat({ token }: { token?: string }) {
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!token) return <p className="alert" role="alert">This confirmation link is incomplete. Open the link from your email again.</p>;
  if (done) return (
    <div className="stack">
      <p className="alert ok" role="status">
        <b>{done.status === "waitlisted" ? "You’re on the waitlist" : "Your place is confirmed"}</b> for {done.event.title}. Reference code: <strong className="mono">{done.code}</strong>. Keep it for check-in; we’ve emailed it to you too.
      </p>
      <Link href={`/events/${done.event.slug}`} className="btn primary">View event</Link>
    </div>
  );

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      setDone(await api<Done>("/api/events/confirm", { body: { token } }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Network problem. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {error && <p className="alert" role="alert">{error}</p>}
      <p className="muted">Your seat is held only once you confirm.</p>
      <button className="btn primary" disabled={busy} onClick={confirm}>{busy ? "Confirming…" : "Confirm my place"}</button>
    </div>
  );
}
