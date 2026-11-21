import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getTeam } from "@/server/teams";
import { Avatar } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";
import { TeamPanel } from "./team-panel";
import { getSetting } from "@/server/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const t = await getTeam(null, slug);
  return { title: t?.name ?? "Team", description: t?.description?.slice(0, 160) };
}

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const v = await getViewer();
  const [t, join] = await Promise.all([getTeam(v, slug), getSetting("join")]);
  if (!t) notFound();
  return (
    <>
      <PageHead eyebrow={`Team · ${t.status}`} title={t.name}>{t.description}</PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) 340px", gap: 40, alignItems: "start" }}>
          <div className="stack">
            {t.objective && <section><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", marginBottom: 14 }}>Objective</h2><p style={{ whiteSpace: "pre-wrap" }}>{t.objective}</p></section>}
            {t.problem && <section><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", marginBottom: 14 }}>Challenge</h2><Link className="link" href={`/problems/${t.problem.slug}`}>{t.problem.title}</Link></section>}
            <section>
              <h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", marginBottom: 14 }}>Members · {t.members.length}/{t.maxSize}</h2>
              <div className="grid c2">
                {t.members.map((m) => (
                  <div key={m.userId} className="card person">
                    <Avatar name={m.name} src={m.avatarUrl} size="md" />
                    <div><h3><Link href={`/members/${m.slug}`}>{m.name}</Link></h3><div className="role">{m.role}{m.branch ? ` · ${m.branch}` : ""}</div></div>
                  </div>
                ))}
              </div>
            </section>
            <section className="row small">
              {t.repoUrl && <a href={t.repoUrl} target="_blank" rel="noopener noreferrer" className="link">Repository ↗</a>}
              {t.demoUrl && <a href={t.demoUrl} target="_blank" rel="noopener noreferrer" className="link">Demo ↗</a>}
            </section>
          </div>
          <aside className="stack">
            <div className="card">
              <h3>Looking for</h3>
              <div className="chips" style={{ marginBottom: 10 }}>{t.skills.length ? t.skills.map((s) => <span key={s} className="chip">{s}</span>) : <span className="muted small">Open to all skills</span>}</div>
              <p className="small muted" style={{ margin: 0 }}>{t.status === "recruiting" ? `${Math.max(0, t.maxSize - t.members.length)} spot${t.maxSize - t.members.length === 1 ? "" : "s"} left` : `Currently ${t.status}`}</p>
            </div>
            <TeamPanel
              team={JSON.parse(JSON.stringify(t))}
              canCollaborate={!!v?.perms.has("team.collaborate")}
              signedIn={!!v}
              canModerate={!!v?.perms.has("team.moderate")}
              meId={v?.id ?? null}
              applicationsOpen={join.applicationsOpen}
            />
          </aside>
        </div>
        <style>{`@media (max-width: 900px){ .grid[style*="340px"]{ grid-template-columns: 1fr !important; } }`}</style>
      </div>
    </>
  );
}
