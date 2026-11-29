import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getRoadmap } from "@/server/roadmaps";
import { DifficultyChip } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";
import { RoadmapView } from "./roadmap-view";
import { JsonLd, ORG, abs } from "@/components/seo/json-ld";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = await getRoadmap(null, slug);
  return { title: r?.title ?? "Roadmap", description: r?.description };
}

export default async function RoadmapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getViewer();
  const r = await getRoadmap(viewer, slug);
  if (!r) notFound();
  const topics = r.stages.flatMap((s) => s.topics);
  const done = topics.filter((t) => t.done).length;
  const resumeId = r.lastTopicId && topics.find((t) => t.id === r.lastTopicId && !t.done)?.id ? r.lastTopicId : topics.find((t) => !t.done)?.id ?? null;
  return (
    <>
      {r.status === "published" && <JsonLd data={{
        "@type": "Course", name: r.title, description: r.description, url: abs(`/learn/${slug}`), about: r.topic,
        educationalLevel: r.difficulty, isAccessibleForFree: true, inLanguage: "en",
        ...(r.prerequisites && { coursePrerequisites: r.prerequisites }),
        ...(r.estimatedHours && { timeRequired: `PT${r.estimatedHours}H` }),
        syllabusSections: r.stages.map((s) => ({ "@type": "Syllabus", name: s.title })),
        provider: { "@type": "Organization", "@id": ORG["@id"], name: ORG.name, url: ORG.url },
      }} />}
      <PageHead
        crumbs={[["Learning Hub", "/learn"]]}
        eyebrow={`Learning Hub · ${r.topic}`}
        title={r.title}
        actions={r.canManage ? <Link href={`/learn/manage/${r.id}`} className="btn">Edit roadmap</Link> : undefined}
      >
        {r.description}
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        {r.status !== "published" && <div className="alert warn">This roadmap is <b>{r.status}</b> and not visible to the public.</div>}
        <div className="row" style={{ marginBottom: 28 }}>
          <DifficultyChip level={r.difficulty} />
          {r.estimatedHours && <span className="chip">~{r.estimatedHours} hours</span>}
          <span className="chip">{r.stages.length} stages · {topics.length} topics</span>
          {r.division && <span className="chip">{r.division.name}</span>}
        </div>
        {r.prerequisites && <p className="muted"><b style={{ color: "var(--fg)" }}>Prerequisites:</b> {r.prerequisites}</p>}
        <RoadmapView
          roadmapId={r.id}
          stages={JSON.parse(JSON.stringify(r.stages))}
          signedIn={!!viewer}
          canTrack={!!viewer?.perms.has("library.save")}
          saved={r.saved}
          goal={r.goal}
          targetDate={r.targetDate ? new Date(r.targetDate).toISOString().slice(0, 10) : ""}
          resumeId={resumeId}
          initialDone={done}
          published={r.status === "published"}
        />
      </div>
    </>
  );
}
