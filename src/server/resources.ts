import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parseList } from "@/lib/utils";

// Read queries shared by the API routes and server components (no HTTP concerns here).

export type ResourceListOptions = { featured?: boolean; page?: number; take?: number };

export async function listResources(f: ResourceListOptions, userId?: string) {
  const where: Prisma.ResourceWhereInput = { status: "published" };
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
