type Res = { id: string; kind: string; title: string; url: string | null; note: string | null };
type Topic = { id: string; title: string; description: string | null; estimatedMinutes: number | null; resources: Res[] };
type Stage = { id: string; title: string; description: string | null; topics: Topic[] };

const KIND: Record<string, string> = { reading: "Read", video: "Watch", docs: "Docs", paper: "Paper", practice: "Practice", project: "Project" };

export function RoadmapView({ stages }: { stages: Stage[] }) {
  return (
    <div className="roadmap-view">
      {stages.map((s, si) => (
        <section key={s.id} className="stage" aria-labelledby={`st-${s.id}`}>
          <h2 id={`st-${s.id}`} style={{ fontSize: "1.05rem", marginBottom: 4 }}>Stage {si + 1} · {s.title}</h2>
          {s.description && <p className="muted small">{s.description}</p>}
          {s.topics.map((t, ti) => (
            <details key={t.id} className="topic" open={si === 0 && ti === 0}>
              <summary>
                <span className="topic-title">{t.title}</span>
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
  );
}
