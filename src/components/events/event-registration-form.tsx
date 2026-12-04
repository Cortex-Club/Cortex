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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ code: string | null; status: string; confirmationSent: boolean } | null>(null);

  function clearFieldError(key: string) {
    setError("");
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function fieldLabel(key: string) {
    if (key === "name") return "Full name";
    if (key === "email") return "Email address";
    if (key === "consent") return "Consent";
    if (key.startsWith("answers.")) return questions.find((question) => question.key === key.slice(8))?.label ?? "Registration answer";
    return key;
  }

  function focusField(key: string) {
    const id = key === "name" ? "event-name" : key === "email" ? "event-email" : key === "consent" ? "event-consent" : key.startsWith("answers.") ? `event-${key.slice(8)}` : "";
    const target = id ? document.getElementById(id) : null;
    target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    target?.focus({ preventScroll: true });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trap = new FormData(event.currentTarget).get("_cortex_hp");
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      const res = await api<{ code: string | null; status: string; confirmationSent: boolean }>(`/api/events/${encodeURIComponent(slug)}/register`, { body: { name, email, answers, consent, _cortex_hp: typeof trap === "string" ? trap : "" } });
      setResult(res);
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = err.fields ?? {};
        setFieldErrors(fields);
        setError(err.message);
        const firstField = Object.keys(fields)[0];
        if (firstField) requestAnimationFrame(() => focusField(firstField));
      } else setError("Registration could not be submitted. Try again.");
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
      {error && <div className="alert error" role="alert">
        {error}
        {Object.keys(fieldErrors).length > 0 && <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>{Object.entries(fieldErrors).map(([key, message]) => <li key={key}><button type="button" onClick={() => focusField(key)} style={{ padding: 0, border: 0, background: "none", color: "inherit", textAlign: "left", textDecoration: "underline", cursor: "pointer" }}>{fieldLabel(key)}: {message}</button></li>)}</ul>}
      </div>}
      <div className="field">
        <label htmlFor="event-name">Full name</label>
        <input id="event-name" className="input" autoComplete="name" required minLength={2} maxLength={100} value={name} onChange={(e) => { setName(e.target.value); clearFieldError("name"); }} aria-invalid={!!fieldErrors.name} aria-describedby={fieldErrors.name ? "event-name-error" : undefined} />
        {fieldErrors.name && <span id="event-name-error" className="err" role="status">{fieldErrors.name}</span>}
      </div>
      <div className="field">
        <label htmlFor="event-email">Email address</label>
        <input id="event-email" className="input" type="email" autoComplete="email" required maxLength={200} readOnly={verifiedAccount} value={email} onChange={(e) => { setEmail(e.target.value); clearFieldError("email"); }} aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? "event-email-error" : undefined} />
        {verifiedAccount && <span className="help">Uses your verified CORTEX email address.</span>}
        {fieldErrors.email && <span id="event-email-error" className="err" role="status">{fieldErrors.email}</span>}
      </div>
      {questions.map((q) => {
        const key = `answers.${q.key}`;
        const id = `event-${q.key}`;
        return <div className="field" key={q.key}>
          <label htmlFor={id}>{q.label}{q.required && <span aria-hidden="true" style={{ color: "var(--accent)" }}> *</span>}</label>
          <textarea id={id} className="input" rows={3} required={q.required} maxLength={1200} value={answers[q.key] ?? ""} onChange={(e) => { setAnswers((v) => ({ ...v, [q.key]: e.target.value })); clearFieldError(key); }} aria-invalid={!!fieldErrors[key]} aria-describedby={fieldErrors[key] ? `${id}-error` : undefined} />
          {fieldErrors[key] && <span id={`${id}-error`} className="err" role="status">{fieldErrors[key]}</span>}
        </div>;
      })}
      <div className="field">
        <label className="check" htmlFor="event-consent"><input id="event-consent" type="checkbox" required checked={consent} onChange={(e) => { setConsent(e.target.checked); clearFieldError("consent"); }} aria-invalid={!!fieldErrors.consent} aria-describedby={fieldErrors.consent ? "event-consent-error" : undefined} /><span>I agree that CORTEX may use these details to manage this event registration.</span></label>
        {fieldErrors.consent && <span id="event-consent-error" className="err" role="status">{fieldErrors.consent}</span>}
      </div>
      <button className="btn primary" type="submit" disabled={busy || !hydrated}>{busy ? "Submitting…" : buttonLabel}</button>
    </form>
  );
}
