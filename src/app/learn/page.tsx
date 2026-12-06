import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { listRoadmaps } from "@/server/roadmaps";
import { RoadmapCard } from "@/components/cards";
import { Empty, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Learning Hub", description: "Free, structured learning roadmaps for AI, machine learning and software, curated by the CORTEX student developer community." };
export const dynamic = "force-dynamic";

type SP = { page?: string };
const PER_PAGE = 12;

export default async function LearnPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const roadmaps = await listRoadmaps(null);
  const canManage = !!viewer && (viewer.perms.has("roadmap.manage") || (viewer.perms.has("roadmap.manage_division") && viewer.isLead));

  const pages = Math.max(1, Math.ceil(roadmaps.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const slice = roadmaps.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  return (
    <>
      <PageHead kind="learning" eyebrow="Learning Hub" title="Learning roadmaps"
        actions={canManage ? <Link href="/learn/manage" className="btn">Manage roadmaps</Link> : undefined}>
        Ordered stages with reading, video, documentation and practice for each topic. Browse the material and follow each roadmap at your own pace.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <h2 className="rm-heading">All roadmaps</h2>
        {slice.length
          ? <div className="grid c3">{slice.map((r) => <RoadmapCard key={r.id} r={r} />)}</div>
          : <Empty>No roadmaps have been published yet.</Empty>}
        <Pagination page={page} pages={pages} base="/learn" params={{}} />
      </div>
    </>
  );
}
