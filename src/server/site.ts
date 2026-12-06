import { db } from "@/lib/db";
import { DEFAULT_ABOUT, DEFAULT_CONTACT, DEFAULT_DIVISION_SECTION, DEFAULT_HERO, DEFAULT_JOIN } from "@/lib/constants";
import { parseJson } from "@/lib/utils";

export const SETTING_DEFAULTS = {
  about: DEFAULT_ABOUT,
  hero: DEFAULT_HERO,
  contact: DEFAULT_CONTACT,
  divisionSection: DEFAULT_DIVISION_SECTION,
  join: DEFAULT_JOIN,
  memories: { show: true },
} as const;
export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSetting<K extends SettingKey>(key: K): Promise<(typeof SETTING_DEFAULTS)[K]> {
  const row = await db.siteSetting.findUnique({ where: { key: key as string } });
  const value = { ...SETTING_DEFAULTS[key], ...parseJson<object>(row?.value, {}) } as (typeof SETTING_DEFAULTS)[K];
  // Past its closing date the join form is closed everywhere (Join page, header, API) without anyone pressing Unpublish.
  if (key === "join") { const j = value as typeof SETTING_DEFAULTS.join; if (j.closesAt && Date.parse(j.closesAt) <= Date.now()) j.applicationsOpen = false; }
  return value;
}

export async function getDivisions() {
  return db.division.findMany({
    orderBy: { sortOrder: "asc" },
    // Real figures for the homepage panels: approved members in the division, and its live roadmaps.
    include: { _count: { select: {
      profiles: { where: { user: { membershipStatus: "approved" } } },
      roadmaps: { where: { status: "published", stages: { some: { archivedAt: null } } } },
    } } },
  });
}

/** Years that have a visible team, newest first. */
export async function teamYears() {
  const rows = await db.leadershipEntry.groupBy({ by: ["year"], where: { visible: true }, orderBy: { year: "desc" } });
  return rows.map((r) => r.year);
}

/**
 * The team shown as current (homepage, profile tags): the newest year that has started. A team added ahead of time
 * for a future year stays "upcoming" until its year comes; with only future teams, the nearest one is shown.
 */
export function currentTeamYear(years: number[], now = new Date().getFullYear()) {
  return years.find((y) => y <= now) ?? years.at(-1) ?? now;
}

export async function getLeadership(year: number) {
  return db.leadershipEntry.findMany({ where: { visible: true, year }, orderBy: [{ sortOrder: "asc" }], include: { division: { select: { name: true, slug: true } } } });
}

export async function getAnnouncements(take = 3) {
  return db.announcement.findMany({ where: { published: true, OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }, orderBy: [{ pinned: "desc" }, { createdAt: "desc" }], take });
}
