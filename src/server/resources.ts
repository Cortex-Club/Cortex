import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parseList } from "@/lib/utils";

// Read queries shared by the API routes and server components (no HTTP concerns here).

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
