import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/auth";
import { DIFFICULTY } from "@/lib/constants";
import { parseList, toList, uniqueSlug } from "@/lib/utils";
import { audit } from "@/lib/audit";
import { body, need, ok, router, viewerOf } from "../core";
import { listResources } from "../resources";

export const resources = router();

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
  publishedOn: z.string().trim().optional().nullable().refine((v) => !v || !Number.isNaN(Date.parse(v)), "Enter a valid date."),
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
