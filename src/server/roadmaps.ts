import { db } from "@/lib/db";
import { canManageRoadmap, type Viewer } from "@/lib/auth";

// Read queries shared by the API routes and server components (no HTTP concerns here).

export async function listRoadmaps(viewer: Viewer | null, opts: { featured?: boolean; take?: number } = {}) {
  const rows = await db.roadmap.findMany({
    // A roadmap with no stages yet is an empty shell: keep it off the public lists until it has content.
    where: { status: "published", stages: { some: { archivedAt: null } }, ...(opts.featured ? { featured: true } : {}) },
    orderBy: [{ featured: "desc" }, { title: "asc" }],
    take: opts.take,
    include: {
      division: { select: { name: true, slug: true } },
      stages: { where: { archivedAt: null }, include: { topics: { where: { archivedAt: null }, select: { id: true } } } },
    },
  });
  const done = viewer
    ? await db.topicProgress.findMany({ where: { userId: viewer.id, topic: { stage: { roadmap: { id: { in: rows.map((r) => r.id) } } } } }, select: { topic: { select: { stage: { select: { roadmapId: true } } } } } })
    : [];
  const doneBy = new Map<string, number>();
  done.forEach((d) => doneBy.set(d.topic.stage.roadmapId, (doneBy.get(d.topic.stage.roadmapId) ?? 0) + 1));
  const saved = viewer ? new Set((await db.roadmapSave.findMany({ where: { userId: viewer.id }, select: { roadmapId: true } })).map((s) => s.roadmapId)) : new Set<string>();
  return rows.map((r) => {
    const topics = r.stages.reduce((n, s) => n + s.topics.length, 0);
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      description: r.description,
      topic: r.topic,
      difficulty: r.difficulty,
      estimatedHours: r.estimatedHours,
      division: r.division,
      stages: r.stages.length,
      topics,
      done: doneBy.get(r.id) ?? 0,
      saved: saved.has(r.id),
    };
  });
}

export async function getRoadmap(viewer: Viewer | null, slug: string) {
  const r = await db.roadmap.findUnique({
    where: { slug },
    include: {
      division: { select: { id: true, name: true, slug: true } },
      stages: {
        where: { archivedAt: null },
        orderBy: { sortOrder: "asc" },
        include: { topics: { where: { archivedAt: null }, orderBy: { sortOrder: "asc" }, include: { resources: { orderBy: { sortOrder: "asc" } } } } },
      },
    },
  });
  if (!r) return null;
  const manage = canManageRoadmap(viewer, r);
  if (r.status !== "published" && !manage) return null;
  const topicIds = r.stages.flatMap((s) => s.topics.map((t) => t.id));
  const [progress, save] = viewer
    ? await Promise.all([
        db.topicProgress.findMany({ where: { userId: viewer.id, topicId: { in: topicIds } }, select: { topicId: true } }),
        db.roadmapSave.findUnique({ where: { userId_roadmapId: { userId: viewer.id, roadmapId: r.id } } }),
      ])
    : [[], null];
  const doneSet = new Set(progress.map((p) => p.topicId));
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description,
    topic: r.topic,
    difficulty: r.difficulty,
    prerequisites: r.prerequisites,
    estimatedHours: r.estimatedHours,
    status: r.status,
    division: r.division,
    canManage: manage,
    saved: !!save,
    goal: save?.goal ?? null,
    targetDate: save?.targetDate ?? null,
    lastTopicId: save?.lastTopicId ?? null,
    stages: r.stages.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      topics: s.topics.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        estimatedMinutes: t.estimatedMinutes,
        done: doneSet.has(t.id),
        resources: t.resources.map((x) => ({ id: x.id, kind: x.kind, title: x.title, url: x.url, note: x.note })),
      })),
    })),
  };
}
export type RoadmapDoc = NonNullable<Awaited<ReturnType<typeof getRoadmap>>>;
