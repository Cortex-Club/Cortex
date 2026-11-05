import { db } from "@/lib/db";
import { DEFAULT_ABOUT, DEFAULT_CONTACT, DEFAULT_DIVISION_SECTION, DEFAULT_HERO, DEFAULT_JOIN } from "@/lib/constants";
import { parseJson } from "@/lib/utils";

export const SETTING_DEFAULTS = {
  about: DEFAULT_ABOUT,
  hero: DEFAULT_HERO,
  contact: DEFAULT_CONTACT,
  divisionSection: DEFAULT_DIVISION_SECTION,
  join: DEFAULT_JOIN,
} as const;
export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSetting<K extends SettingKey>(key: K): Promise<(typeof SETTING_DEFAULTS)[K]> {
  const row = await db.siteSetting.findUnique({ where: { key: key as string } });
  return { ...SETTING_DEFAULTS[key], ...parseJson<object>(row?.value, {}) } as (typeof SETTING_DEFAULTS)[K];
}

export async function getDivisions() {
  return db.division.findMany({ orderBy: { sortOrder: "asc" } });
}

export async function getLeadership() {
  const rows = await db.leadershipEntry.findMany({ where: { visible: true }, orderBy: [{ sortOrder: "asc" }], include: { division: { select: { name: true, slug: true } } } });
  return rows;
}

export async function getAnnouncements(take = 3) {
  return db.announcement.findMany({ where: { published: true }, orderBy: [{ pinned: "desc" }, { createdAt: "desc" }], take });
}
