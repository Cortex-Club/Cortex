import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { TEAM_STATUS } from "@/lib/constants";
import { listTeams } from "@/server/teams";
import { Empty, FilterForm, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Teams", description: "Find CORTEX project teams, see what they are building and discover open roles." };
export const dynamic = "force-dynamic";

type SP = { q?: string; status?: string; skill?: string; page?: string };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const res = await listTeams({ q: sp.q, status: sp.status, skill: sp.skill, page: Number(sp.page) || 1 });
  const canCreate = !!viewer?.perms.has("team.create");
  return (
    <>
      <PageHead kind="teams" eyebrow="Collaboration" title="Teams" stats={[{ value: res.total, label: sp.q || sp.status || sp.skill ? "Matching teams" : "Teams" }]} actions={canCreate ? <Link href="/teams/new" className="btn primary">Create a team</Link> : undefined}>
        Project teams bring members together across divisions. Anyone can browse; approved members can create teams, request to join and collaborate.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <FilterForm action="/teams">
          <div className="field grow"><label htmlFor="q">Search</label><input id="q" className="input" name="q" defaultValue={sp.q} placeholder="Team name or objective" /></div>
          <div className="field"><label htmlFor="skill">Skill</label><input id="skill" className="input" name="skill" defaultValue={sp.skill} placeholder="e.g. PyTorch" /></div>
          <div className="field"><label htmlFor="status">Status</label><select id="status" name="status" className="input" defaultValue={sp.status ?? ""}><option value="">Not archived</option>{TEAM_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
        </FilterForm>
        <h2 className="sr-only">Teams</h2>
        {res.items.length ? (
          <div className="grid c3">
            {res.items.map((t) => (
              <article key={t.id} className="card hover" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="meta"><span className={`chip ${t.status === "recruiting" ? "solid" : "on"}`}>{t.status}</span><span>{t.members}/{t.maxSize} members</span>{t.status === "recruiting" && t.positions > 0 && <span>· {t.positions} open</span>}</div>
                <h3 style={{ margin: 0 }}><Link href={`/teams/${t.slug}`}>{t.name}</Link></h3>
                <p className="small muted" style={{ margin: 0 }}>{t.description.length > 160 ? t.description.slice(0, 160) + "…" : t.description}</p>
                {t.problem && <div className="small">Challenge: <Link className="link" href={`/problems/${t.problem.slug}`}>{t.problem.title}</Link></div>}
                <div className="chips" style={{ marginTop: "auto" }}>{t.skills.slice(0, 4).map((s) => <span className="chip" key={s}>{s}</span>)}</div>
                <Link className="btn sm" href={`/teams/${t.slug}`}>{t.status === "recruiting" && t.positions > 0 ? "View team & apply" : "View team"} <span aria-hidden="true">→</span></Link>
              </article>
            ))}
          </div>
        ) : <Empty>No teams yet. {canCreate && <Link href="/teams/new" className="link">Start the first one.</Link>}</Empty>}
        <Pagination page={res.page} pages={res.pages} base="/teams" params={{ q: sp.q, skill: sp.skill, status: sp.status }} />
      </div>
    </>
  );
}
