import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { DIFFICULTY } from "@/lib/constants";
import { listRoadmaps } from "@/server/roadmaps";
import { RoadmapCard } from "@/components/cards";
import { Empty, FilterForm, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Learning Hub", description: "Structured learning roadmaps for AI and machine learning." };
export const dynamic = "force-dynamic";

type SP = { q?: string; topic?: string; level?: string; page?: string };
const PER_PAGE = 12;

export default async function LearnPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const roadmaps = await listRoadmaps(null);
  const canManage = !!viewer && (viewer.perms.has("roadmap.manage") || (viewer.perms.has("roadmap.manage_division") && viewer.isLead));

  // ponytail: filtered in memory; the published list is small. Move into the query if it grows past a few hundred.
  const q = sp.q?.trim().toLowerCase();
  const topics = [...new Set(roadmaps.map((r) => r.topic))].sort();
  const shown = roadmaps.filter((r) =>
    (!q || `${r.title} ${r.description} ${r.topic}`.toLowerCase().includes(q)) &&
    (!sp.topic || r.topic === sp.topic) &&
    (!sp.level || r.difficulty.toLowerCase() === sp.level));
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const slice = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const filtered = !!(q || sp.topic || sp.level);
  const chipHref = (topic?: string) => {
    const p = new URLSearchParams();
    if (sp.q) p.set("q", sp.q);
    if (sp.level) p.set("level", sp.level);
    if (topic) p.set("topic", topic);
    const s = p.toString();
    return s ? `/learn?${s}` : "/learn";
  };

  return (
    <>
      <PageHead kind="learning" eyebrow="Learning Hub" title="Learning roadmaps"
        actions={canManage ? <Link href="/learn/manage" className="btn">Manage roadmaps</Link> : undefined}>
        Ordered stages with reading, video, documentation and practice for each topic. Browse the material and follow each roadmap at your own pace.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <FilterForm action="/learn" active={!!(sp.q || sp.topic || sp.level)}>
          <div className="field grow"><label htmlFor="q">Search</label><input id="q" className="input" name="q" defaultValue={sp.q} placeholder="Python, transformers, statistics…" /></div>
          <div className="field"><label htmlFor="level">Level</label>
            <select id="level" name="level" className="input" defaultValue={sp.level ?? ""}><option value="">Any level</option>{DIFFICULTY.map((d) => <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>)}</select></div>
          {sp.topic && <input type="hidden" name="topic" value={sp.topic} />}
        </FilterForm>
        {topics.length > 1 && (
          <nav className="chips rm-topics" aria-label="Topics">
            <Link href={chipHref()} className={`chip ${sp.topic ? "" : "on"}`} aria-current={sp.topic ? undefined : "page"}>All topics</Link>
            {topics.map((t) => <Link key={t} href={chipHref(t)} className={`chip ${sp.topic === t ? "on" : ""}`} aria-current={sp.topic === t ? "page" : undefined}>{t}</Link>)}
          </nav>
        )}
        <h2 className="rm-heading">{filtered ? `${shown.length} ${shown.length === 1 ? "match" : "matches"}` : "All roadmaps"}</h2>
        {slice.length
          ? <div className="grid c3">{slice.map((r) => <RoadmapCard key={r.id} r={r} />)}</div>
          : <Empty>{roadmaps.length ? <>No roadmaps match. <Link href="/learn" className="link">Clear filters</Link></> : "No roadmaps have been published yet."}</Empty>}
        <Pagination page={page} pages={pages} base="/learn" params={{ q: sp.q, topic: sp.topic, level: sp.level }} />
      </div>
    </>
  );
}
