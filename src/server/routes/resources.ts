import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/auth";
import { DIFFICULTY } from "@/lib/constants";
import { parseList, toList, uniqueSlug } from "@/lib/utils";
import { audit } from "@/lib/audit";
import { body, need, ok, router, viewerOf } from "../core";

export const resources = router();

export type ResourceFilters = { q?: string; topic?: string; difficulty?: string; tag?: string; featured?: boolean; page?: number; take?: number };

export async function listResources(f: ResourceFilters, userId?: string) {
  const where: Prisma.ResourceWhereInput = { status: "published" };
  if (f.q) where.OR = [{ title: { contains: f.q, mode: "insensitive" } }, { summary: { contains: f.q, mode: "insensitive" } }, { publisher: { contains: f.q, mode: "insensitive" } }, { tags: { contains: f.q, mode: "insensitive" } }];
  if (f.topic) where.topic = f.topic;
  if (f.difficulty) where.difficulty = f.difficulty;
  if (f.tag) where.tags = { contains: `"${f.tag}"` };
  if (f.featured) where.featured = true;
  const take = f.take ?? 12;
  const page = Math.max(1, f.page ?? 1);
  const [rows, total] = await Promise.all([
    db.resource.findMany({
      where,
      orderBy: [{ publishedOn: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * take,
      take,
      include: userId ? { bookmarks: { where: { userId }, select: { userId: true } } } : undefined,
    }),
    db.resource.count({ where }),
  ]);
  return {
    items: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      publisher: r.publisher,
      url: r.url,
      summary: r.summary,
      publishedOn: r.publishedOn,
      topic: r.topic,
      tags: parseList(r.tags),
      difficulty: r.difficulty,
      readMinutes: r.readMinutes,
      whyRead: r.whyRead,
      prerequisites: r.prerequisites,
      featured: r.featured,
      saved: "bookmarks" in r ? (r.bookmarks as unknown[]).length > 0 : false,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / take)),
  };
}
export type ResourceItem = Awaited<ReturnType<typeof listResources>>["items"][number];

export async function resourceTopics() {
  const rows = await db.resource.findMany({ where: { status: "published" }, select: { topic: true }, distinct: ["topic"], orderBy: { topic: "asc" } });
  return rows.map((r) => r.topic);
}

resources.get("/", async (c) => {
  const q = c.req.query();
  return c.json(await listResources({ q: q.q, topic: q.topic, difficulty: q.difficulty, tag: q.tag, page: Number(q.page) || 1 }, viewerOf(c)?.id));
});

resources.post("/:id/bookmark", async (c) => {
  const v = need(c, "library.save");
  const id = c.req.param("id");
  if (!(await db.resource.findFirst({ where: { id, status: "published" } }))) throw new HttpError(404, "Resource not found.");
  const key = { userId_resourceId: { userId: v.id, resourceId: id } };
  const had = await db.resourceBookmark.findUnique({ where: key });
  if (had) await db.resourceBookmark.delete({ where: key });
  else await db.resourceBookmark.create({ data: { userId: v.id, resourceId: id } });
  return ok(c, { saved: !had });
});

// ── Curation (administrators) ──
export const resourceSchema = z.object({
  title: z.string().trim().min(3).max(200),
  publisher: z.string().trim().min(2).max(120),
  url: z.string().trim().url("Enter the original URL.").refine((u) => /^https?:\/\//.test(u), "Use an http(s) link."),
  summary: z.string().trim().min(20, "Write a short original summary (20+ characters).").max(900),
  publishedOn: z.string().trim().optional().nullable(),
  topic: z.string().trim().min(2).max(60),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  difficulty: z.enum(DIFFICULTY),
  readMinutes: z.number().int().min(1).max(600).nullable().optional(),
  whyRead: z.string().trim().max(600).nullable().optional(),
  prerequisites: z.string().trim().max(400).nullable().optional(),
  status: z.enum(["draft", "published", "archived"]).default("published"),
  featured: z.boolean().default(false),
});

export const adminResources = router();

adminResources.get("/", async (c) => {
  need(c, "resource.curate");
  const rows = await db.resource.findMany({ orderBy: { createdAt: "desc" } });
  return c.json({ items: rows.map((r) => ({ ...r, tags: parseList(r.tags) })) });
});

adminResources.post("/", async (c) => {
  const v = need(c, "resource.curate");
  const d = await body(c, resourceSchema);
  const slug = await uniqueSlug(d.title, async (s) => !!(await db.resource.findUnique({ where: { slug: s } })));
  const r = await db.resource.create({ data: { ...d, tags: toList(d.tags), slug, publishedOn: d.publishedOn ? new Date(d.publishedOn) : null, createdById: v.id } });
  await audit(v.id, "resource.create", { type: "resource", id: r.id }, { title: r.title });
  return ok(c, { id: r.id });
});

adminResources.put("/:id", async (c) => {
  const v = need(c, "resource.curate");
  const d = await body(c, resourceSchema);
  const r = await db.resource.update({ where: { id: c.req.param("id") }, data: { ...d, tags: toList(d.tags), publishedOn: d.publishedOn ? new Date(d.publishedOn) : null } }).catch(() => null);
  if (!r) throw new HttpError(404, "Resource not found.");
  await audit(v.id, "resource.update", { type: "resource", id: r.id }, { title: r.title, status: r.status });
  return ok(c);
});

adminResources.delete("/:id", async (c) => {
  const v = need(c, "resource.curate");
  const r = await db.resource.delete({ where: { id: c.req.param("id") } }).catch(() => null);
  if (!r) throw new HttpError(404, "Resource not found.");
  await audit(v.id, "resource.delete", { type: "resource", id: r.id }, { title: r.title });
  return ok(c);
});
