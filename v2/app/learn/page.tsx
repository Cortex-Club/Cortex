import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { listRoadmaps } from "@/server/roadmaps";
import { RoadmapCard } from "@/components/cards";
import { Empty } from "@/components/ui/misc";
import { PageHead } from "~/components/ui/page-head";

export const metadata: Metadata = { title: "Learning Hub", description: "Structured learning roadmaps for AI and machine learning." };
export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const viewer = await getViewer();
  const roadmaps = await listRoadmaps(viewer);
  const mine = roadmaps.filter((r) => r.saved || r.done > 0);
  const canManage = !!viewer && (viewer.perms.has("roadmap.manage") || (viewer.perms.has("roadmap.manage_division") && viewer.isLead));
  return (
    <>
      <PageHead kind="learning" eyebrow="Learning Hub" title="Learning roadmaps" actions={canManage ? <Link href="/learn/manage" className="btn">Manage roadmaps</Link> : undefined}>
        Ordered stages with the best reading, video, documentation and practice for each topic. Anyone can follow along; sign in to save roadmaps and track your own progress.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        {mine.length > 0 && (
          <section style={{ marginBottom: 48 }} aria-labelledby="mine">
            <h2 id="mine" className="muted" style={{ fontSize: "0.8rem", letterSpacing: "0.2em" }}>Continue learning</h2>
            <div className="grid c3">{mine.map((r) => <RoadmapCard key={r.id} r={r} />)}</div>
          </section>
        )}
        <h2 className="muted" style={{ fontSize: "0.8rem", letterSpacing: "0.2em" }}>All roadmaps</h2>
        {roadmaps.length ? <div className="grid c3">{roadmaps.map((r) => <RoadmapCard key={r.id} r={r} />)}</div> : <Empty>No roadmaps have been published yet.</Empty>}
      </div>
    </>
  );
}
