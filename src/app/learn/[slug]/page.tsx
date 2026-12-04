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
  const stages = r.stages.map(({ id, title, description, topics }) => ({
    id, title, description,
    topics: topics.map(({ id: topicId, title: topicTitle, description: topicDescription, estimatedMinutes, resources }) => ({
      id: topicId, title: topicTitle, description: topicDescription, estimatedMinutes, resources,
    })),
  }));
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
          <span className="chip">{r.stages.length} stages · {stages.reduce((n, stage) => n + stage.topics.length, 0)} topics</span>
          {r.division && <span className="chip">{r.division.name}</span>}
        </div>
        {r.prerequisites && <p className="muted"><b style={{ color: "var(--fg)" }}>Prerequisites:</b> {r.prerequisites}</p>}
        <RoadmapView stages={JSON.parse(JSON.stringify(stages))} />
      </div>
    </>
  );
}
