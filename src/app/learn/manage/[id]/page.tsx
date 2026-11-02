import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { canManageRoadmap, getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRoadmap } from "@/server/routes/roadmaps";
import { RoadmapEditor, type RoadmapDraft } from "@/components/roadmap-editor";
import { PageHead } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Edit roadmap" };
export const dynamic = "force-dynamic";

export default async function EditRoadmap({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  if (!v) redirect(`/login?next=/learn/manage/${id}`);
  const divisions = await db.division.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });
  const fullAccess = v.perms.has("roadmap.manage");

  let draft: RoadmapDraft;
  if (id === "new") {
    if (!fullAccess && !(v.perms.has("roadmap.manage_division") && v.isLead)) notFound();
    draft = { title: "", description: "", topic: "", difficulty: "beginner", prerequisites: "", estimatedHours: "", divisionId: fullAccess ? "" : v.leadDivisionIds[0] ?? "", featured: false, status: "draft", stages: [{ title: "", description: "", topics: [] }] };
  } else {
    const r = await db.roadmap.findUnique({ where: { id } });
    if (!r || !canManageRoadmap(v, r)) notFound();
    const doc = await getRoadmap(v, r.slug);
    if (!doc) notFound();
    draft = {
      id: r.id, title: r.title, description: r.description, topic: r.topic, difficulty: r.difficulty, prerequisites: r.prerequisites ?? "", estimatedHours: r.estimatedHours ? String(r.estimatedHours) : "",
      divisionId: r.divisionId ?? "", featured: r.featured, status: r.status,
      stages: doc.stages.map((s) => ({ id: s.id, title: s.title, description: s.description ?? "", topics: s.topics.map((t) => ({ id: t.id, title: t.title, description: t.description ?? "", estimatedMinutes: t.estimatedMinutes ? String(t.estimatedMinutes) : "", resources: t.resources.map((x) => ({ kind: x.kind, title: x.title, url: x.url ?? "", note: x.note ?? "" })) })) })),
    };
  }
  return (
    <>
      <PageHead eyebrow="Learning Hub" title={id === "new" ? "New roadmap" : "Edit roadmap"} />
      <div className="container" style={{ paddingBottom: 80 }}>
        <RoadmapEditor initial={draft} divisions={divisions} canSetDivision={fullAccess} canFeature={fullAccess} />
      </div>
    </>
  );
}
