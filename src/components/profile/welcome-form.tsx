"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { ACADEMIC_YEARS, BRANCHES, PROFILE_INTERESTS } from "@/lib/constants";
import { PhotoEditor } from "./photo-editor";
import { useHydrated } from "@/components/ui/auto-form";
import { UsernameField } from "./username-field";

export type WelcomeQuestion = { key: string; label: string; help: string | null; type: string; options: string[]; required: boolean; min: number | null; max: number | null };

const INPUT_TYPE: Record<string, string> = { number: "number", email: "email", url: "url", phone: "tel", date: "date" };
type Initial = { username: string; displayName: string; avatarUrl: string; branch: string; academicYear: string; githubUrl: string; skills: string; interests: string[] };

/** The one-time welcome step after sign-up: who you are, then the admin's own questions. */
export function WelcomeForm({ initial, questions, next }: { initial: Initial; questions: WelcomeQuestion[]; next: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [v, setV] = useState(initial);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Initial>(k: K, val: Initial[K]) => {
    setV((c) => ({ ...c, [k]: val }));
    setErrors((current) => { const next = { ...current }; delete next[k]; return next; });
  };
  const canSkip = !questions.some((q) => q.required);

  async function submit(skip: boolean) {
    setBusy(true);
    setErrors({});
    setMessage("");
    try {
      const body = skip ? { answers: {} } : {
        username: v.username, displayName: v.displayName, branch: v.branch, academicYear: v.academicYear,
        githubUrl: v.githubUrl, skills: v.skills.split(",").map((s) => s.trim()).filter(Boolean), interests: v.interests, answers,
      };
      await api("/api/me/welcome", { body });
      router.push(next);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError) { setErrors(e.fields ?? {}); setMessage(e.message); } else setMessage("Network problem. Please try again.");
      setBusy(false);
    }
  }

  const err = (k: string) => errors[k] ? <span className="err">{errors[k]}</span> : null;
  return (
    <form method="post" className="welcome-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }}>
      {message && <div className="alert error" role="alert">{message}</div>}

      <section className="welcome-step" aria-labelledby="w-you">
        <h2 id="w-you"><span>01</span> You</h2>
        <div className="welcome-photo" aria-invalid={!!errors.avatarUrl}>
          <span className="label">Profile photo</span>
          <PhotoEditor name={v.displayName} value={v.avatarUrl} onChange={async (url) => {
            // Saved right away, so "Skip for now" keeps the photo too.
            await api("/api/me/profile", { method: "PATCH", body: { avatarUrl: url || null } });
            set("avatarUrl", url);
            setErrors((e) => ({ ...e, avatarUrl: "" }));
          }}
            note={initial.avatarUrl && v.avatarUrl === initial.avatarUrl ? "Your photo from Google/GitHub. It is already set; change it any time." : undefined} />
          {err("avatarUrl")}
        </div>
        <div className="form-grid">
          <UsernameField value={v.username} onChange={(u) => set("username", u)} current={initial.username} error={errors.username} />
          <div className="field">
            <label htmlFor="f-displayName">Display name <span aria-hidden="true" style={{ color: "var(--accent)" }}>*</span></label>
            <input id="f-displayName" className="input" required minLength={2} maxLength={80} value={v.displayName} onChange={(e) => set("displayName", e.target.value)} aria-invalid={!!errors.displayName} />
            {err("displayName")}
          </div>
          <div className="field">
            <label htmlFor="f-branch">Branch</label>
            <select id="f-branch" className="input" value={v.branch} onChange={(e) => set("branch", e.target.value)} aria-invalid={!!errors.branch}>
              <option value="">Select…</option>{BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            {err("branch")}
          </div>
          <div className="field">
            <label htmlFor="f-year">Year</label>
            <select id="f-year" className="input" value={v.academicYear} onChange={(e) => set("academicYear", e.target.value)} aria-invalid={!!errors.academicYear}>
              <option value="">Select…</option>{ACADEMIC_YEARS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            {err("academicYear")}
          </div>
          <div className="field full">
            <label htmlFor="f-github">GitHub</label>
            <input id="f-github" className="input" type="url" placeholder="https://github.com/you" value={v.githubUrl} onChange={(e) => set("githubUrl", e.target.value)} />
            {initial.githubUrl && v.githubUrl === initial.githubUrl && <span className="help">Linked from your GitHub sign-in.</span>}
            {err("githubUrl")}
          </div>
        </div>
      </section>

      <section className="welcome-step" aria-labelledby="w-skills">
        <h2 id="w-skills"><span>02</span> Skills &amp; interests</h2>
        <div className="field">
          <label htmlFor="f-skills">Skills</label>
          <input id="f-skills" className="input" placeholder="Python, PyTorch, SQL (comma-separated)" value={v.skills} onChange={(e) => set("skills", e.target.value)} />
          {err("skills")}
        </div>
        <fieldset className="interest-options" style={{ marginTop: 16 }} aria-invalid={!!errors.interests}>
          <legend className="label" style={{ marginBottom: 10 }}>What are you into?</legend>
          {PROFILE_INTERESTS.map((i) => {
            const on = v.interests.includes(i);
            return <button key={i} type="button" className={`interest-option${on ? " is-selected" : ""}`} aria-pressed={on}
              onClick={() => set("interests", on ? v.interests.filter((x) => x !== i) : [...v.interests, i])}><span className="interest-check" aria-hidden="true">{on ? "✓" : "+"}</span>{i}</button>;
          })}
        </fieldset>
        {err("interests")}
      </section>

      {questions.length > 0 && (
        <section className="welcome-step" aria-labelledby="w-more">
          <h2 id="w-more"><span>03</span> A few questions</h2>
          <div className="stack">
            {questions.map((q) => {
              const id = `q-${q.key}`;
              const val = answers[q.key] ?? (q.type === "checkbox" ? [] : "");
              const on = (x: string | string[]) => {
                setAnswers((a) => ({ ...a, [q.key]: x }));
                setErrors((current) => { const next = { ...current }; delete next[`answers.${q.key}`]; return next; });
              };
              const lim = q.type === "number" ? { min: q.min ?? undefined, max: q.max ?? undefined } : { minLength: q.min ?? undefined, maxLength: q.max ?? undefined };
              return (
                <div key={q.key} className="field">
                  <label htmlFor={id}>{q.label}{q.required && <span aria-hidden="true" style={{ color: "var(--accent)" }}> *</span>}</label>
                  {q.type === "checkbox" && Array.isArray(val) ? (
                    <div className="choice-row" role="group" aria-labelledby={id} aria-invalid={!!errors[`answers.${q.key}`]}>
                      <span id={id} hidden>{q.label}</span>
                      {q.options.map((o) => {
                        const picked = val.includes(o);
                        return <button key={o} type="button" role="checkbox" aria-checked={picked} disabled={!picked && !!q.max && val.length >= q.max} className={`chip${picked ? " solid" : ""}`} onClick={() => on(picked ? val.filter((x) => x !== o) : [...val, o])}>{o}</button>;
                      })}
                    </div>
                  ) : q.type === "select" || q.type === "radio" ? (
                    <div className="choice-row" role="radiogroup" aria-labelledby={id} aria-invalid={!!errors[`answers.${q.key}`]}>
                      <span id={id} hidden>{q.label}</span>
                      {q.options.map((o) => <button key={o} type="button" role="radio" aria-checked={val === o} className={`chip${val === o ? " solid" : ""}`} onClick={() => on(val === o ? "" : o)}>{o}</button>)}
                    </div>
                  ) : q.type === "textarea" ? (
                    <textarea id={id} className="input" rows={3} required={q.required} {...lim} value={String(val)} onChange={(e) => on(e.target.value)} aria-invalid={!!errors[`answers.${q.key}`]} />
                  ) : (
                    <input id={id} className="input" type={INPUT_TYPE[q.type] ?? "text"} required={q.required} {...(q.type === "date" ? {} : lim)} value={String(val)} onChange={(e) => on(e.target.value)} aria-invalid={!!errors[`answers.${q.key}`]} />
                  )}
                  {q.help && <span className="help">{q.help}</span>}
                  {err(`answers.${q.key}`)}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="row welcome-actions">
        <button className="btn primary" type="submit" disabled={busy || !hydrated}>{busy ? "Saving…" : "Finish and continue"}</button>
        {canSkip && <button type="button" className="btn" disabled={busy || !hydrated} onClick={() => void submit(true)}>Skip for now</button>}
      </div>
    </form>
  );
}
