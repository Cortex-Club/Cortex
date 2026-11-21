"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

type Res = { id: string; kind: string; title: string; url: string | null; note: string | null };
type Topic = { id: string; title: string; description: string | null; estimatedMinutes: number | null; done: boolean; resources: Res[] };
type Stage = { id: string; title: string; description: string | null; topics: Topic[] };

const KIND: Record<string, string> = { reading: "Read", video: "Watch", docs: "Docs", paper: "Paper", practice: "Practice", project: "Project" };

export function RoadmapView({ roadmapId, stages, signedIn, canTrack, saved, goal, targetDate, resumeId, published }: { roadmapId: string; stages: Stage[]; signedIn: boolean; canTrack: boolean; saved: boolean; goal: string | null; targetDate: string; resumeId: string | null; initialDone: number; published: boolean }) {
  const router = useRouter();
  const [done, setDone] = useState<Record<string, boolean>>(() => Object.fromEntries(stages.flatMap((s) => s.topics.map((t) => [t.id, t.done]))));
  const [isSaved, setIsSaved] = useState(saved);
  const [g, setG] = useState({ goal: goal ?? "", targetDate });
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const all = useMemo(() => stages.flatMap((s) => s.topics), [stages]);
  const count = all.filter((t) => done[t.id]).length;
  const pct = all.length ? Math.round((count / all.length) * 100) : 0;
  const minutes = all.filter((t) => !done[t.id]).reduce((n, t) => n + (t.estimatedMinutes ?? 0), 0);

  async function toggle(t: Topic) {
    if (!canTrack) return router.push(signedIn ? "/verify-email" : "/login");
    const next = !done[t.id];
    setDone((d) => ({ ...d, [t.id]: next }));
    setErr("");
    try {
      await api(`/api/roadmaps/topics/${t.id}/progress`, { body: { done: next } });
      setIsSaved(true);
    } catch (e) {
      setDone((d) => ({ ...d, [t.id]: !next }));
      setErr(e instanceof ApiError ? e.message : "Could not save progress.");
    }
  }

  async function saveGoal(saveIt: boolean) {
    if (!canTrack) return router.push(signedIn ? "/verify-email" : "/login");
    setErr("");
    try {
      await api(`/api/roadmaps/${roadmapId}/save`, { body: { saved: saveIt, goal: g.goal || null, targetDate: g.targetDate || null } });
      setIsSaved(saveIt);
      setMsg(saveIt ? "Saved to your dashboard." : "Removed from your saved roadmaps.");
      router.refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not save.");
    }
  }

  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) 300px", alignItems: "start", gap: 40 }}>
      <div>
        {err && <div className="alert" role="alert">{err}</div>}
        {stages.map((s, si) => (
          <section key={s.id} className="stage" aria-labelledby={`st-${s.id}`}>
            <h2 id={`st-${s.id}`} style={{ fontSize: "1.05rem", marginBottom: 4 }}>Stage {si + 1} · {s.title}</h2>
            {s.description && <p className="muted small">{s.description}</p>}
            {s.topics.map((t) => (
              <details key={t.id} className={`topic ${done[t.id] ? "done" : ""}`} open={t.id === resumeId}>
                <summary>
                  <button type="button" className={`tick ${done[t.id] ? "on" : ""}`} aria-pressed={!!done[t.id]} aria-label={`Mark “${t.title}” ${done[t.id] ? "incomplete" : "complete"}`} disabled={!published} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(t); }}>
                    {done[t.id] && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg>}
                  </button>
                  <span style={{ flex: 1, fontWeight: 600 }}>{t.title}{t.id === resumeId && <span className="chip on" style={{ marginLeft: 10 }}>{count ? "Resume here" : "Start here"}</span>}</span>
                  {t.estimatedMinutes && <span className="small muted">{t.estimatedMinutes >= 60 ? `${Math.round(t.estimatedMinutes / 6) / 10} h` : `${t.estimatedMinutes} min`}</span>}
                </summary>
                <div className="body">
                  {t.description && <p className="small muted" style={{ marginTop: 0 }}>{t.description}</p>}
                  <ul className="res-list">
                    {t.resources.map((r) => (
                      <li key={r.id}>
                        <span className="res-kind">{KIND[r.kind] ?? r.kind}</span>
                        {r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="link">{r.title} ↗</a> : <span>{r.title}</span>}
                        {r.note && <span className="small muted">— {r.note}</span>}
                      </li>
                    ))}
                    {t.resources.length === 0 && <li className="muted small">No materials attached yet.</li>}
                  </ul>
                </div>
              </details>
            ))}
          </section>
        ))}
        {stages.length === 0 && <div className="empty">This roadmap has no stages yet.</div>}
      </div>

      <aside className="stack" style={{ position: "sticky", top: "calc(var(--header-h) + 20px)" }} aria-label="Your progress">
        <div className="card">
          <h3>Your progress</h3>
          {signedIn ? (
            <>
              <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
              <p className="small" style={{ margin: "10px 0 0" }}><b>{count}</b> of {all.length} topics · {pct}%{minutes > 0 && count < all.length ? ` · ~${Math.max(1, Math.round(minutes / 60))} h left` : ""}</p>
              <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "16px 0" }} />
              <div className="field"><label htmlFor="goal">Personal goal</label><input id="goal" className="input" value={g.goal} onChange={(e) => setG({ ...g, goal: e.target.value })} placeholder="e.g. Finish before exams" maxLength={300} /></div>
              <div className="field" style={{ marginTop: 14 }}><label htmlFor="td">Target date</label><input id="td" type="date" className="input" value={g.targetDate} onChange={(e) => setG({ ...g, targetDate: e.target.value })} /></div>
              {msg && <p className="small" role="status" style={{ color: "var(--muted)" }}>{msg}</p>}
              <div className="row" style={{ marginTop: 16 }}>
                <button className="btn sm primary" onClick={() => saveGoal(true)}>{isSaved ? "Update goal" : "Save roadmap"}</button>
                {isSaved && <button className="btn sm" onClick={() => saveGoal(false)}>Unsave</button>}
              </div>
            </>
          ) : (
            <>
              <p className="small muted">Progress is personal to you. Create a free account to save this roadmap, tick off topics and pick up where you left off.</p>
              <div className="row"><Link href="/register" className="btn sm primary">Create account</Link><Link href="/login" className="btn sm">Sign in</Link></div>
            </>
          )}
        </div>
      </aside>
      <style>{`@media (max-width: 900px){ .grid[style*="300px"]{ grid-template-columns: 1fr !important; } .grid[style*="300px"] aside{ position: static !important; order: -1; } }`}</style>
    </div>
  );
}
