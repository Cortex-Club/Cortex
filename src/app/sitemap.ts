import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/utils";
import { listMemories } from "@/server/memories";

const base = appUrl();

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, events, roadmaps, problems, teams, members, memories] = await Promise.all([
    db.post.findMany({ where: { status: "published" }, select: { slug: true, updatedAt: true } }),
    db.event.findMany({ where: { published: true, archived: false }, select: { slug: true, updatedAt: true } }),
    db.roadmap.findMany({ where: { status: "published", stages: { some: { archivedAt: null } } }, select: { slug: true, updatedAt: true } }),
    db.problem.findMany({ where: { approval: "approved" }, select: { slug: true, updatedAt: true } }),
    db.team.findMany({ where: { status: { not: "archived" } }, select: { slug: true, updatedAt: true } }),
    // Public profiles (the rule getMember applies) of Community members and article authors: the ones the directory
    // and bylines link to. Learner-only profiles are thin pages and stay out.
    db.profile.findMany({
      where: { isPublic: true, user: { accountStatus: "active", emailVerifiedAt: { not: null }, OR: [{ membershipStatus: "approved" }, { posts: { some: { status: "published" } } }] } },
      select: { slug: true, updatedAt: true },
    }),
    listMemories(),
  ]);
  const fixed: MetadataRoute.Sitemap = [
    ["", "weekly", 1], ["/privacy", "yearly", 0.25], ["/terms", "yearly", 0.25],
    ["/events", "weekly", 0.8], ["/insights", "daily", 0.8], ["/research", "weekly", 0.8],
    ["/learn", "weekly", 0.8], ["/problems", "daily", 0.8], ["/teams", "daily", 0.7], ["/team", "monthly", 0.7], ["/members", "weekly", 0.6], ["/join", "monthly", 0.6],
    ["/memories", "monthly", 0.6], ["/brand", "yearly", 0.3],
  ].map(([path, changeFrequency, priority]) => ({ url: `${base}${path}`, changeFrequency: changeFrequency as MetadataRoute.Sitemap[number]["changeFrequency"], priority: priority as number }));
  const dynamic: MetadataRoute.Sitemap = [
    ...posts.map((x) => ({ url: `${base}/insights/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...events.map((x) => ({ url: `${base}/events/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...roadmaps.map((x) => ({ url: `${base}/learn/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...problems.map((x) => ({ url: `${base}/problems/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
    ...teams.map((x) => ({ url: `${base}/teams/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
    ...memories.map((x) => ({ url: `${base}/memories/${x.slug}`, changeFrequency: "yearly" as const, priority: 0.4 })),
    ...members.map((x) => ({ url: `${base}/members/${x.slug}`, lastModified: x.updatedAt, changeFrequency: "monthly" as const, priority: 0.4 })),
  ];
  return [...fixed, ...dynamic];
}
