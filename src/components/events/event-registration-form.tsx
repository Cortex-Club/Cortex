"use client";

import { useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useHydrated } from "@/components/ui/auto-form";

type Question = { key: string; label: string; required: boolean };

export function EventRegistrationForm({ slug, questions, buttonLabel = "Complete website registration", name: initialName = "", email: initialEmail = "", signedIn = false, verifiedAccount = false }: { slug: string; questions: Question[]; buttonLabel?: string; name?: string; email?: string; signedIn?: boolean; verifiedAccount?: boolean }) {
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ code: string | null; status: string; confirmationSent: boolean } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trap = new FormData(event.currentTarget).get("_cortex_hp");
    setBusy(true);
    setError("");
    try {
      const res = await api<{ code: string | null; status: string; confirmationSent: boolean }>(`/api/events/${encodeURIComponent(slug)}/register`, { body: { name, email, answers, consent, _cortex_hp: typeof trap === "string" ? trap : "" } });
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Registration could not be submitted. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (result?.status === "pending") return (
    <div className="alert ok" role="status">
      <b>Check your email to confirm your place.</b>
      <p style={{ margin: "8px 0" }}>We sent a confirmation link to {email}. Your seat is not held until you click it.</p>
      <p className="small">Can’t find it? Check spam, or submit the form again to get a new email.</p>
    </div>
  );

  if (result) return (
    <div className="alert ok" role="status">
      <b>{result.status === "waitlisted" ? "You’re on the waitlist." : "Your place is confirmed."}</b>
      <p style={{ margin: "8px 0" }}>Your reference code: <strong className="mono">{result.code}</strong>. Keep it for event check-in.</p>
      {result.confirmationSent && <p className="small">A confirmation has also been sent to {email}.</p>}
      {signedIn && <p className="small">You can find your event registration in your account dashboard.</p>}
      {!signedIn && <p className="small">You can <a className="link" href="/register">create a CORTEX account</a> separately if you’d like a member profile.</p>}
    </div>
  );

  return (
    <form method="post" className="event-form stack" onSubmit={submit}>
      <input type="text" name="_cortex_hp" className="honeypot" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="field"><label htmlFor="event-name">Full name</label><input id="event-name" className="input" autoComplete="name" required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label htmlFor="event-email">Email address</label><input id="event-email" className="input" type="email" autoComplete="email" required maxLength={200} readOnly={verifiedAccount} value={email} onChange={(e) => setEmail(e.target.value)} />{verifiedAccount && <span className="help">Uses your verified CORTEX email address.</span>}</div>
      {questions.map((q) => <div className="field" key={q.key}><label htmlFor={`event-${q.key}`}>{q.label}{q.required && <span aria-hidden="true" style={{ color: "var(--accent)" }}> *</span>}</label><textarea id={`event-${q.key}`} className="input" rows={3} required={q.required} maxLength={1200} value={answers[q.key] ?? ""} onChange={(e) => setAnswers((v) => ({ ...v, [q.key]: e.target.value }))} /></div>)}
      <label className="check"><input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>I agree that CORTEX may use these details to manage this event registration.</span></label>
      <button className="btn primary" type="submit" disabled={busy || !hydrated}>{busy ? "Submitting…" : buttonLabel}</button>
    </form>
  );
}
