"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { confirmDialog } from "@/components/ui/confirm";
import { DIFFICULTY, RESOURCE_KINDS } from "@/lib/constants";

type Res = { kind: string; title: string; url: string; note: string };
type Topic = { id?: string; title: string; description: string; estimatedMinutes: string; resources: Res[] };
type Stage = { id?: string; title: string; description: string; topics: Topic[] };
export type RoadmapDraft = {
  id?: string;
  title: string; description: string; topic: string; difficulty: string; prerequisites: string; estimatedHours: string;
  divisionId: string; featured: boolean; status: string; stages: Stage[];
};

const move = <T,>(arr: T[], i: number, d: number) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const c = [...arr];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
};

export function RoadmapEditor({ initial, divisions, canSetDivision, canFeature }: { initial: RoadmapDraft; divisions: { id: string; name: string }[]; canSetDivision: boolean; canFeature: boolean }) {
  const router = useRouter();
  const [d, setD] = useState<RoadmapDraft>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const upStage = (i: number, p: Partial<Stage>) => setD((x) => ({ ...x, stages: x.stages.map((s, j) => (j === i ? { ...s, ...p } : s)) }));
  const upTopic = (si: number, ti: number, p: Partial<Topic>) => upStage(si, { topics: d.stages[si].topics.map((t, j) => (j === ti ? { ...t, ...p } : t)) });
  const upRes = (si: number, ti: number, ri: number, p: Partial<Res>) => upTopic(si, ti, { resources: d.stages[si].topics[ti].resources.map((r, j) => (j === ri ? { ...r, ...p } : r)) });

  async function save(status?: string) {
    setBusy(true);
    setMsg(null);
    setErrors({});
    const payload = {
      title: d.title, description: d.description, topic: d.topic, difficulty: d.difficulty,
      prerequisites: d.prerequisites || null,
      estimatedHours: d.estimatedHours ? Number(d.estimatedHours) : null,
      divisionId: d.divisionId || null,
      featured: d.featured,
      status: status ?? d.status,
      stages: d.stages.map((s) => ({
        id: s.id, title: s.title, description: s.description || null,
        topics: s.topics.map((t) => ({
          id: t.id, title: t.title, description: t.description || null,
          estimatedMinutes: t.estimatedMinutes ? Number(t.estimatedMinutes) : null,
          resources: t.resources.filter((r) => r.title.trim()).map((r) => ({ kind: r.kind, title: r.title, url: r.url || null, note: r.note || null })),
        })),
      })),
    };
    try {
      if (d.id) {
        await api(`/api/roadmaps/${d.id}`, { method: "PUT", body: payload });
        setMsg({ kind: "ok", text: "Saved. Learner progress is preserved — removed topics are archived, not deleted." });
        if (status) setD((x) => ({ ...x, status }));
        router.refresh();
      } else {
        const r = await api<{ id: string }>("/api/roadmaps", { body: payload });
        router.replace(`/learn/manage/${r.id}`);
      }
    } catch (e) {
      if (e instanceof ApiError) { setErrors(e.fields ?? {}); setMsg({ kind: "err", text: e.message }); } else setMsg({ kind: "err", text: "Network problem." });
    } finally {
      setBusy(false);
    }
  }

  const E = ({ k }: { k: string }) => (errors[k] ? <span className="err">{errors[k]}</span> : null);

  return (
    <div className="stack">
      {msg && <div className={`alert ${msg.kind === "ok" ? "ok" : "error"}`} role={msg.kind === "err" ? "alert" : "status"}>{msg.text}</div>}
      <div className="card">
        <div className="form-grid">
          <div className="field full"><label htmlFor="rt">Title</label><input id="rt" className="input" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /><E k="title" /></div>
          <div className="field full"><label htmlFor="rd">Description</label><textarea id="rd" className="input" rows={3} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} /><E k="description" /></div>
          <div className="field"><label htmlFor="rtp">Topic</label><input id="rtp" className="input" value={d.topic} onChange={(e) => setD({ ...d, topic: e.target.value })} placeholder="e.g. Deep Learning" /><E k="topic" /></div>
          <div className="field"><label htmlFor="rdf">Difficulty</label><select id="rdf" className="input" value={d.difficulty} onChange={(e) => setD({ ...d, difficulty: e.target.value })}>{DIFFICULTY.map((x) => <option key={x}>{x}</option>)}</select><E k="difficulty" /></div>
          <div className="field"><label htmlFor="rh">Estimated hours</label><input id="rh" type="number" min={1} className="input" value={d.estimatedHours} onChange={(e) => setD({ ...d, estimatedHours: e.target.value })} /><E k="estimatedHours" /></div>
          <div className="field"><label htmlFor="rp">Prerequisites</label><input id="rp" className="input" value={d.prerequisites} onChange={(e) => setD({ ...d, prerequisites: e.target.value })} /><E k="prerequisites" /></div>
          {canSetDivision ? (
            <div className="field"><label htmlFor="rdv">Division (leads of this division can edit)</label><select id="rdv" className="input" value={d.divisionId} onChange={(e) => setD({ ...d, divisionId: e.target.value })}><option value="">Society-wide</option>{divisions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><E k="divisionId" /></div>
          ) : <div className="field"><span className="label">Division</span><span className="muted small">{divisions.find((x) => x.id === d.divisionId)?.name ?? "—"}</span></div>}
          {canFeature && <div className="field"><label className="check" style={{ alignSelf: "center" }}><input type="checkbox" checked={d.featured} onChange={(e) => setD({ ...d, featured: e.target.checked })} /><span>Feature on the home page</span></label><E k="featured" /></div>}
        </div>
      </div>

      {d.stages.map((s, si) => (
        <div key={s.id ?? `n${si}`} className="card">
          <div className="row between">
            <h3 style={{ margin: 0 }}>Stage {si + 1}</h3>
            <span className="row">
              <button type="button" className="btn sm" onClick={() => setD({ ...d, stages: move(d.stages, si, -1) })} aria-label="Move stage up">↑</button>
              <button type="button" className="btn sm" onClick={() => setD({ ...d, stages: move(d.stages, si, 1) })} aria-label="Move stage down">↓</button>
              <button type="button" className="btn sm danger" onClick={async () => { if ((await confirmDialog({ message: "Remove this stage? Its topics are archived; learner progress is kept." })) !== null) setD({ ...d, stages: d.stages.filter((_, j) => j !== si) }); }}>Remove</button>
            </span>
          </div>
          <div className="form-grid" style={{ marginTop: 12 }}>
            <div className="field"><label>Stage title</label><input className="input" value={s.title} onChange={(e) => upStage(si, { title: e.target.value })} /><E k={`stages.${si}.title`} /></div>
            <div className="field"><label>Stage description</label><input className="input" value={s.description} onChange={(e) => upStage(si, { description: e.target.value })} /><E k={`stages.${si}.description`} /></div>
          </div>
          {s.topics.map((t, ti) => (
            <details key={t.id ?? `n${ti}`} className="panel" open={!t.id}>
              <summary>{ti + 1}. {t.title || "Untitled topic"}</summary>
              <div className="inner">
                <div className="form-grid">
                  <div className="field"><label>Topic title</label><input className="input" value={t.title} onChange={(e) => upTopic(si, ti, { title: e.target.value })} /><E k={`stages.${si}.topics.${ti}.title`} /></div>
                  <div className="field"><label>Estimated minutes</label><input type="number" min={1} className="input" value={t.estimatedMinutes} onChange={(e) => upTopic(si, ti, { estimatedMinutes: e.target.value })} /><E k={`stages.${si}.topics.${ti}.estimatedMinutes`} /></div>
                  <div className="field full"><label>Description</label><textarea className="input" rows={2} value={t.description} onChange={(e) => upTopic(si, ti, { description: e.target.value })} /><E k={`stages.${si}.topics.${ti}.description`} /></div>
                </div>
                <span className="label">Materials</span>
                {t.resources.map((r, ri) => (
                  <div key={ri} className="row" style={{ margin: "8px 0", alignItems: "flex-start" }}>
                    <div className="field" style={{ flex: "0 0 120px" }}><select className="input" aria-label="Kind" value={r.kind} onChange={(e) => upRes(si, ti, ri, { kind: e.target.value })}>{RESOURCE_KINDS.map((k) => <option key={k}>{k}</option>)}</select><E k={`stages.${si}.topics.${ti}.resources.${ri}.kind`} /></div>
                    <div className="field" style={{ flex: 2, minWidth: 160 }}><input className="input" placeholder="Title" aria-label="Material title" value={r.title} onChange={(e) => upRes(si, ti, ri, { title: e.target.value })} /><E k={`stages.${si}.topics.${ti}.resources.${ri}.title`} /></div>
                    <div className="field" style={{ flex: 2, minWidth: 160 }}><input className="input" placeholder="https://…" aria-label="Material URL" value={r.url} onChange={(e) => upRes(si, ti, ri, { url: e.target.value })} /><E k={`stages.${si}.topics.${ti}.resources.${ri}.url`} /></div>
                    <button type="button" className="btn sm" onClick={() => upTopic(si, ti, { resources: t.resources.filter((_, j) => j !== ri) })} aria-label="Remove material">✕</button>
                  </div>
                ))}
                <div className="row" style={{ marginTop: 10 }}>
                  <button type="button" className="btn sm" onClick={() => upTopic(si, ti, { resources: [...t.resources, { kind: "reading", title: "", url: "", note: "" }] })}>+ Material</button>
                  <button type="button" className="btn sm" onClick={() => upStage(si, { topics: move(s.topics, ti, -1) })} aria-label="Move topic up">↑</button>
                  <button type="button" className="btn sm" onClick={() => upStage(si, { topics: move(s.topics, ti, 1) })} aria-label="Move topic down">↓</button>
                  <button type="button" className="btn sm danger" onClick={async () => { if ((await confirmDialog({ message: "Remove this topic? It is archived and learners' completion records are kept." })) !== null) upStage(si, { topics: s.topics.filter((_, j) => j !== ti) }); }}>Remove topic</button>
                </div>
              </div>
            </details>
          ))}
          <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={() => upStage(si, { topics: [...s.topics, { title: "", description: "", estimatedMinutes: "", resources: [] }] })}>+ Topic</button>
        </div>
      ))}
      <div><button type="button" className="btn" onClick={() => setD({ ...d, stages: [...d.stages, { title: "", description: "", topics: [] }] })}>+ Add stage</button></div>

      <div className="card row between" style={{ position: "sticky", bottom: 12, zIndex: 5, background: "var(--surface)", boxShadow: "0 8px 24px rgb(0 0 0 / 0.18)" }}>
        <span className="small muted">Status: <b style={{ color: "var(--fg)" }}>{d.status}</b></span>
        <span className="row">
          <button className="btn" disabled={busy} onClick={() => save()}>{d.id ? "Save changes" : "Create draft"}</button>
          {d.status !== "published" && <button className="btn primary" disabled={busy} onClick={() => save("published")}>Publish</button>}
          {d.status === "published" && <button className="btn" disabled={busy} onClick={() => save("archived")}>Archive</button>}
          {d.status === "archived" && <button className="btn" disabled={busy} onClick={() => save("draft")}>Move to draft</button>}
        </span>
      </div>
    </div>
  );
}
