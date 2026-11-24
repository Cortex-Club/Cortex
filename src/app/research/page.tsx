import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { DIFFICULTY } from "@/lib/constants";
import { listResources, resourceTopics } from "@/server/resources";
import { ResourceCard } from "@/components/cards";
import { Empty, FilterForm, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Research Radar", description: "Curated external research and technical reading, linked to original sources." };
export const dynamic = "force-dynamic";

type SP = { q?: string; topic?: string; difficulty?: string; tag?: string; page?: string };

export default async function ResearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const [res, topics] = await Promise.all([listResources({ q: sp.q, topic: sp.topic, difficulty: sp.difficulty, tag: sp.tag, page: Number(sp.page) || 1 }, viewer?.id), resourceTopics()]);
  return (
    <>
      <PageHead kind="research" eyebrow="Research Radar" title="Research Radar" stats={[{ value: res.total, label: "Hand-picked reads" }, { value: topics.length, label: "Topics" }]}>
        Hand-picked papers, lab write-ups and engineering posts. Each entry links to the original source with our own short summary — we never republish the articles themselves.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <FilterForm action="/research">
          <div className="field grow"><label htmlFor="q">Search</label><input id="q" className="input" name="q" defaultValue={sp.q} placeholder="Topic, title or publisher" /></div>
          <div className="field"><label htmlFor="topic">Topic</label>
            <select id="topic" name="topic" className="input" defaultValue={sp.topic ?? ""}><option value="">All topics</option>{topics.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div className="field"><label htmlFor="difficulty">Difficulty</label>
            <select id="difficulty" name="difficulty" className="input" defaultValue={sp.difficulty ?? ""}><option value="">Any</option>{DIFFICULTY.map((d) => <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>)}</select></div>
          {sp.tag && <input type="hidden" name="tag" value={sp.tag} />}
        </FilterForm>
        {sp.tag && <p><Link href="/research" className="chip solid">#{sp.tag} ✕</Link></p>}
        <h2 className="sr-only">Resources</h2>
        {res.items.length ? <div className="grid c3">{res.items.map((r) => <ResourceCard key={r.id} r={r} viewer={viewer} />)}</div> : <Empty>Nothing matches those filters. <Link href="/research" className="link">Reset</Link></Empty>}
        <Pagination page={res.page} pages={res.pages} base="/research" params={{ q: sp.q, topic: sp.topic, difficulty: sp.difficulty, tag: sp.tag }} />
        <p className="small muted" style={{ marginTop: 32 }}>Resources are curated manually by CORTEX administrators. The data model records a source and external id so automated discovery can be added later without redesign.</p>
      </div>
    </>
  );
}
