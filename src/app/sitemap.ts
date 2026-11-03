import type { MetadataRoute } from "next";
import { db } from "@/lib/db";

const SITE_URL = process.env.APP_URL ?? (process.env.NODE_ENV === "production" ? "https://cortex-club-website.vercel.app" : "http://localhost:3000");
const base = SITE_URL.replace(/\/$/, "");

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, events, roadmaps, problems, teams] = await Promise.all([
    db.post.findMany({ where: { status: "published" }, select: { slug: true, updatedAt: true } }),
    db.event.findMany({ where: { published: true, archived: false }, select: { slug: true, updatedAt: true } }),
    db.roadmap.findMany({ where: { status: "published" }, select: { slug: true, updatedAt: true } }),
    db.problem.findMany({ where: { approval: "approved" }, select: { slug: true, updatedAt: true } }),
    db.team.findMany({ where: { status: { not: "archived" } }, select: { slug: true, updatedAt: true } }),
  ]);
  const fixed: MetadataRoute.Sitemap = [
    ["", "weekly", 1], ["/privacy", "yearly", 0.25], ["/terms", "yearly", 0.25],
    ["/events", "weekly", 0.8], ["/insights", "daily", 0.8], ["/research", "weekly", 0.8],
    ["/learn", "weekly", 0.8], ["/problems", "daily", 0.8], ["/teams", "daily", 0.7], ["/members", "weekly", 0.6], ["/join", "monthly", 0.6],
  ].map(([path, changeFrequency, priority]) => ({ url: `${base}${path}`, changeFrequency: changeFrequency as MetadataRoute.Sitemap[number]["changeFrequency"], priority: priority as number }));
  const dynamic: MetadataRoute.Sitemap = [
    ...posts.map((x) => ({ url: `${base}/insights/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...events.map((x) => ({ url: `${base}/events/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...roadmaps.map((x) => ({ url: `${base}/learn/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...problems.map((x) => ({ url: `${base}/problems/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
    ...teams.map((x) => ({ url: `${base}/teams/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
  return [...fixed, ...dynamic];
}
