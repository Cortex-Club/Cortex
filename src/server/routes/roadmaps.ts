import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, canManageRoadmap, type Viewer } from "@/lib/auth";
import { DIFFICULTY, RESOURCE_KINDS } from "@/lib/constants";
import { uniqueSlug } from "@/lib/utils";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { body, need, needUser, ok, router, viewerOf } from "../core";

export const roadmaps = router();

// ───────── Reads (shared by API and server components) ─────────

export async function listRoadmaps(viewer: Viewer | null, opts: { featured?: boolean; take?: number } = {}) {
  const rows = await db.roadmap.findMany({
    where: { status: "published", ...(opts.featured ? { featured: true } : {}) },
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

roadmaps.get("/", async (c) => c.json({ items: await listRoadmaps(viewerOf(c)) }));

// Editors' list (drafts and archived included), limited to what the viewer may manage.
roadmaps.get("/manage/list", async (c) => {
  const v = viewerOf(c);
  if (!v || !(v.perms.has("roadmap.manage") || (v.perms.has("roadmap.manage_division") && v.isLead))) throw new HttpError(403, "You do not have permission to do that.");
  const rows = await db.roadmap.findMany({
    where: v.perms.has("roadmap.manage") ? {} : { divisionId: { in: v.leadDivisionIds } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, slug: true, title: true, status: true, topic: true, updatedAt: true, divisionId: true },
  });
  return c.json({ items: rows });
});

roadmaps.get("/:slug", async (c) => {
  const doc = await getRoadmap(viewerOf(c), c.req.param("slug"));
  if (!doc) throw new HttpError(404, "Roadmap not found.");
  return c.json({ roadmap: doc });
});

// ───────── Learner progress (individual, keyed by stable topic id) ─────────

roadmaps.post("/:id/save", async (c) => {
  const v = need(c, "library.save");
  const id = c.req.param("id");
  if (!(await db.roadmap.findFirst({ where: { id, status: "published" } }))) throw new HttpError(404, "Roadmap not found.");
  const d = await body(c, z.object({ goal: z.string().trim().max(300).nullable().optional(), targetDate: z.string().nullable().optional(), saved: z.boolean().default(true) }));
  const key = { userId_roadmapId: { userId: v.id, roadmapId: id } };
  if (!d.saved) {
    await db.roadmapSave.deleteMany({ where: { userId: v.id, roadmapId: id } });
    return ok(c, { saved: false });
  }
  const data = { goal: d.goal ?? null, targetDate: d.targetDate ? new Date(d.targetDate) : null };
  await db.roadmapSave.upsert({ where: key, update: data, create: { userId: v.id, roadmapId: id, ...data } });
  return ok(c, { saved: true });
});

roadmaps.post("/topics/:topicId/progress", async (c) => {
  const v = need(c, "library.save");
  await rateLimit(`progress:${v.id}`, 120, 60_000);
  const { done } = await body(c, z.object({ done: z.boolean() }));
  const topic = await db.roadmapTopic.findUnique({ where: { id: c.req.param("topicId") }, include: { stage: { include: { roadmap: true } } } });
  if (!topic || topic.archivedAt || topic.stage.roadmap.status !== "published") throw new HttpError(404, "Topic not found.");
  const roadmapId = topic.stage.roadmapId;
  const key = { userId_topicId: { userId: v.id, topicId: topic.id } };
  if (done) await db.topicProgress.upsert({ where: key, update: {}, create: { userId: v.id, topicId: topic.id } });
  else await db.topicProgress.deleteMany({ where: { userId: v.id, topicId: topic.id } });
  // Working on a roadmap saves it and remembers where the learner stopped.
  await db.roadmapSave.upsert({ where: { userId_roadmapId: { userId: v.id, roadmapId } }, update: { lastTopicId: topic.id }, create: { userId: v.id, roadmapId, lastTopicId: topic.id } });
  return ok(c, { done });
});

// ───────── Authoring (admins; division leads for their own division) ─────────

const resourceSchema = z.object({
  kind: z.enum(RESOURCE_KINDS),
  title: z.string().trim().min(2).max(200),
  url: z.string().trim().max(500).nullable().optional().refine((u) => !u || /^https?:\/\//.test(u), "Use an http(s) link."),
  note: z.string().trim().max(300).nullable().optional(),
});
const topicSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(800).nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(6000).nullable().optional(),
  resources: z.array(resourceSchema).max(30).default([]),
});
const stageSchema = z.object({ id: z.string().optional(), title: z.string().trim().min(2).max(160), description: z.string().trim().max(800).nullable().optional(), topics: z.array(topicSchema).max(60).default([]) });
export const roadmapSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(1500),
  topic: z.string().trim().min(2).max(60),
  difficulty: z.enum(DIFFICULTY),
  prerequisites: z.string().trim().max(500).nullable().optional(),
  estimatedHours: z.number().int().min(1).max(2000).nullable().optional(),
  divisionId: z.string().nullable().optional(),
  featured: z.boolean().optional(),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  stages: z.array(stageSchema).max(30).default([]),
});

function assertDivisionScope(v: Viewer, divisionId: string | null | undefined) {
  if (v.perms.has("roadmap.manage")) return;
  if (!divisionId || !v.leadDivisionIds.includes(divisionId)) throw new HttpError(403, "Division leads can only manage roadmaps for their own division.");
}

roadmaps.post("/", async (c) => {
  const v = viewerOf(c);
  if (!v || !(v.perms.has("roadmap.manage") || v.perms.has("roadmap.manage_division"))) throw new HttpError(v ? 403 : 401, v ? "You do not have permission to do that." : "Please sign in to continue.");
  const d = await body(c, roadmapSchema);
  assertDivisionScope(v, d.divisionId);
  if (d.divisionId && !(await db.division.findUnique({ where: { id: d.divisionId } }))) throw new HttpError(422, "Unknown division.");
  const slug = await uniqueSlug(d.title, async (s) => !!(await db.roadmap.findUnique({ where: { slug: s } })));
  const r = await db.roadmap.create({
    data: { slug, title: d.title, description: d.description, topic: d.topic, difficulty: d.difficulty, prerequisites: d.prerequisites, estimatedHours: d.estimatedHours, divisionId: d.divisionId ?? null, status: d.status, featured: v.perms.has("roadmap.manage") ? !!d.featured : false, createdById: v.id },
  });
  await syncStages(r.id, d.stages);
  await audit(v.id, "roadmap.create", { type: "roadmap", id: r.id }, { title: r.title });
  return ok(c, { id: r.id, slug: r.slug });
});

roadmaps.put("/:id", async (c) => {
  const v = needUser(c);
  const existing = await db.roadmap.findUnique({ where: { id: c.req.param("id") } });
  if (!existing || !canManageRoadmap(v, existing)) throw new HttpError(existing ? 403 : 404, existing ? "You cannot edit this roadmap." : "Roadmap not found.");
  if (!v.emailVerified) throw new HttpError(403, "Please verify your email address first.");
  const d = await body(c, roadmapSchema);
  assertDivisionScope(v, d.divisionId ?? existing.divisionId);
  if (!v.perms.has("roadmap.manage")) d.divisionId = existing.divisionId; // leads cannot move roadmaps between divisions
  await db.roadmap.update({
    where: { id: existing.id },
    data: { title: d.title, description: d.description, topic: d.topic, difficulty: d.difficulty, prerequisites: d.prerequisites, estimatedHours: d.estimatedHours, divisionId: d.divisionId ?? null, status: d.status, ...(v.perms.has("roadmap.manage") ? { featured: !!d.featured } : {}) },
  });
  await syncStages(existing.id, d.stages);
  const action = d.status !== existing.status ? (d.status === "published" ? "roadmap.publish" : d.status === "archived" ? "roadmap.archive" : "roadmap.update") : "roadmap.update";
  await audit(v.id, action, { type: "roadmap", id: existing.id }, { title: d.title, status: d.status });
  return ok(c, { slug: existing.slug });
});

/**
 * Reconcile the submitted outline with the database *by id*:
 *   - existing ids are updated in place (so reordering/renaming never touches learner progress)
 *   - new entries are created
 *   - omitted topics/stages are archived, never deleted, so completed-topic records survive
 */
async function syncStages(roadmapId: string, stages: z.infer<typeof stageSchema>[]) {
  const current = await db.roadmapStage.findMany({ where: { roadmapId, archivedAt: null }, include: { topics: { where: { archivedAt: null }, select: { id: true } } } });
  const keepStage = new Set(stages.map((s) => s.id).filter(Boolean) as string[]);
  const validStage = new Set(current.map((s) => s.id));
  const validTopic = new Set(current.flatMap((s) => s.topics.map((t) => t.id)));
  const keepTopic = new Set<string>();

  for (const [si, s] of stages.entries()) {
    const stageId = s.id && validStage.has(s.id) ? s.id : undefined;
    const stage = stageId
      ? await db.roadmapStage.update({ where: { id: stageId }, data: { title: s.title, description: s.description ?? null, sortOrder: si } })
      : await db.roadmapStage.create({ data: { roadmapId, title: s.title, description: s.description ?? null, sortOrder: si } });
    for (const [ti, t] of s.topics.entries()) {
      const topicData = { title: t.title, description: t.description ?? null, estimatedMinutes: t.estimatedMinutes ?? null, sortOrder: ti, stageId: stage.id, archivedAt: null };
      let topicId: string;
      if (t.id && (validTopic.has(t.id) || (await db.roadmapTopic.findFirst({ where: { id: t.id, stage: { roadmapId } } })))) {
        await db.roadmapTopic.update({ where: { id: t.id }, data: topicData });
        topicId = t.id;
      } else {
        topicId = (await db.roadmapTopic.create({ data: topicData })).id;
      }
      keepTopic.add(topicId);
      await db.topicResource.deleteMany({ where: { topicId } });
      if (t.resources.length) await db.topicResource.createMany({ data: t.resources.map((r, i) => ({ topicId, kind: r.kind, title: r.title, url: r.url ?? null, note: r.note ?? null, sortOrder: i })) });
    }
  }
  const now = new Date();
  const dropStages = current.filter((s) => !keepStage.has(s.id)).map((s) => s.id);
  if (dropStages.length) {
    await db.roadmapTopic.updateMany({ where: { stageId: { in: dropStages } }, data: { archivedAt: now } });
    await db.roadmapStage.updateMany({ where: { id: { in: dropStages } }, data: { archivedAt: now } });
  }
  const dropTopics = [...validTopic].filter((id) => !keepTopic.has(id));
  if (dropTopics.length) await db.roadmapTopic.updateMany({ where: { id: { in: dropTopics }, stage: { archivedAt: null } }, data: { archivedAt: now } });
}

/** Raw editable document for the editor, drafts included, only for users who may manage it. */
roadmaps.get("/:id/edit", async (c) => {
  const v = needUser(c);
  const r = await db.roadmap.findUnique({ where: { id: c.req.param("id") } });
  if (!r || !canManageRoadmap(v, r)) throw new HttpError(404, "Roadmap not found.");
  const doc = await getRoadmap(v, r.slug);
  return c.json({ roadmap: doc });
});
