import type { Metadata } from "next";
import { listResources } from "@/server/resources";
import { ResourceCard } from "@/components/cards";
import { Empty, Pagination } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Research Radar", description: "Curated external research and technical reading, linked to original sources." };
export const dynamic = "force-dynamic";

type SP = { page?: string };

export default async function ResearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const res = await listResources({ page: Number(sp.page) || 1 });
  return (
    <div className="container reading-list-page">
      <header className="reading-list-header">
        <p className="reading-list-label">Reading List</p>
        <h1>Research Radar</h1>
        <p>Hand-picked papers, lab write-ups and engineering posts. Each entry links to its original source with our own short summary.</p>
      </header>
      <h2 className="sr-only">Resources</h2>
      {res.items.length ? <div className="resource-masonry">{res.items.map((r) => <ResourceCard key={r.id} r={r} />)}</div> : <Empty>No resources have been published yet.</Empty>}
      <Pagination page={res.page} pages={res.pages} base="/research" params={{}} />
    </div>
  );
}
