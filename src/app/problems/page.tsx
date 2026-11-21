import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { DIFFICULTY, PROBLEM_STAGES, STAGE_LABEL } from "@/lib/constants";
import { listProblems } from "@/server/problems";
import { ProblemCard } from "@/components/cards";
import { Empty, FilterForm, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Problem Lab", description: "Member-proposed AI and ML challenges you can take on, alone or in a team." };
export const dynamic = "force-dynamic";

type SP = { q?: string; difficulty?: string; stage?: string; page?: string };

export default async function ProblemsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const res = await listProblems(viewer, { q: sp.q, difficulty: sp.difficulty, stage: sp.stage, page: Number(sp.page) || 1 });
  const canSuggest = !!viewer?.perms.has("problem.suggest");
  return (
    <>
      <PageHead kind="problems" eyebrow="Problem Lab" title="Problem Lab" stats={[{ value: res.total, label: sp.q || sp.difficulty || sp.stage ? "Matching challenges" : "Challenges" }]} actions={canSuggest ? <Link href="/problems/suggest" className="btn primary">Suggest a challenge</Link> : undefined}>
        Real problems worth solving, proposed by members and approved by the society. Read them freely; members can express interest, form teams and submit work.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <FilterForm action="/problems">
          <div className="field grow"><label htmlFor="q">Search</label><input id="q" className="input" name="q" defaultValue={sp.q} placeholder="Topic, concept or skill" /></div>
          <div className="field"><label htmlFor="difficulty">Difficulty</label>
            <select id="difficulty" name="difficulty" className="input" defaultValue={sp.difficulty ?? ""}><option value="">Any</option>{DIFFICULTY.map((d) => <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>)}</select></div>
          <div className="field"><label htmlFor="stage">Status</label>
            <select id="stage" name="stage" className="input" defaultValue={sp.stage ?? ""}><option value="">Any</option>{PROBLEM_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></div>
        </FilterForm>
        <h2 className="sr-only">Challenges</h2>
        {res.items.length ? <div className="grid c3">{res.items.map((p) => <ProblemCard key={p.id} p={p} />)}</div> : <Empty>No challenges match. {canSuggest && <Link href="/problems/suggest" className="link">Suggest one</Link>}</Empty>}
        <Pagination page={res.page} pages={res.pages} base="/problems" params={{ q: sp.q, difficulty: sp.difficulty, stage: sp.stage }} />
      </div>
    </>
  );
}
