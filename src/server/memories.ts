import { db } from "@/lib/db";
import { parseJson } from "@/lib/utils";

export type Memory = { slug: string; title: string; category: string; date: string; venue: string | null; coverImage: string | null; photos: string[] };

const fmt = (d: Date, tz: string) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, day: "numeric", month: "short", year: "numeric" }).format(d);

/** Past published events that have photos, newest first: one folder each. */
export async function listMemories(take?: number): Promise<Memory[]> {
  const rows = await db.event.findMany({
    where: { published: true, startsAt: { lt: new Date() }, NOT: { photos: "[]" } },
    orderBy: { startsAt: "desc" },
    take,
    select: { slug: true, title: true, category: true, startsAt: true, timezone: true, venue: true, coverImage: true, photos: true },
  });
  return rows.flatMap((e) => {
    const photos = parseJson<string[]>(e.photos, []);
    return photos.length ? [{ slug: e.slug, title: e.title, category: e.category, date: fmt(e.startsAt, e.timezone), venue: e.venue, coverImage: e.coverImage, photos }] : [];
  });
}

export async function getMemory(slug: string) {
  return (await listMemories()).find((m) => m.slug === slug) ?? null;
}
