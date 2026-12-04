// Cached, viewer-independent reads for the homepage and site chrome. See src/lib/public-cache.ts.
// Only call the list* versions here for anonymous visitors: signed-in views are personalised and stay live.
import { db } from "@/lib/db";
import { publicCache } from "@/lib/public-cache";
import { getAnnouncements, getDivisions, getSetting } from "./site";
import { getCurrentTeam } from "./profiles";
import { listPosts } from "./posts";
import { listResources } from "./resources";
import { listRoadmaps } from "./roadmaps";
import { listMemories } from "./memories";

export const cachedSetting = publicCache(getSetting, "setting") as typeof getSetting;
export const cachedAnnouncements = publicCache(getAnnouncements, "announcements");
export const cachedDivisions = publicCache(getDivisions, "divisions");
export const cachedCurrentTeam = publicCache(getCurrentTeam, "current-team");
export const cachedPosts = publicCache(listPosts, "posts");
export const cachedMemories = publicCache(listMemories, "memories");
export const cachedAnonResources = publicCache((f: Parameters<typeof listResources>[0]) => listResources(f), "resources-anon");
export const cachedAnonRoadmaps = publicCache((opts: Parameters<typeof listRoadmaps>[1]) => listRoadmaps(null, opts), "roadmaps-anon");
export const cachedMemberCount = publicCache(() => db.user.count({
  where: {
    membershipStatus: "approved",
    accountStatus: "active",
    emailVerifiedAt: { not: null },
    roles: { some: { role: { key: { in: ["member", "associate", "cortex_team_lead", "division_lead"] } } } },
  },
}), "member-count");
export const cachedUpcomingEvents = publicCache(
  (take: number) => db.event.findMany({ where: { published: true, archived: false, startsAt: { gte: new Date() } }, orderBy: { startsAt: "asc" }, take }),
  "upcoming-events",
);
