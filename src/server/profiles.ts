import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { Viewer } from "@/lib/auth";
import { parseList } from "@/lib/utils";

type ProfileRow = Prisma.ProfileGetPayload<{ include: { user: { select: { id: true; membershipStatus: true; roles: { include: { role: true } } } }; division: true } }>;

export const profileInclude = {
  user: { select: { id: true, membershipStatus: true, roles: { include: { role: true } } } },
  division: true,
} satisfies Prisma.ProfileInclude;

export type PublicProfile = {
  slug: string;
  name: string;
  avatarUrl: string | null;
  branch: string | null;
  academicYear: string | null;
  bio: string | null;
  skills: string[];
  interests: string[];
  githubUrl: string | null;
  xUrl: string | null;
  isMember: boolean;
  isLead: boolean;
  division: { slug: string; name: string } | null;
  // Present ONLY when the owner enabled visibility AND the viewer is an approved member (or the owner).
  contact?: { email?: string; phone?: string };
};

/**
 * The single place a profile becomes public JSON. Contact details are stripped here, so every code path
 * (directory, profile page, search, API) inherits identical privacy behaviour.
 */
export function serializeProfile(p: ProfileRow, viewer: Viewer | null): PublicProfile {
  const isMember = p.user.membershipStatus === "approved" && p.user.roles.some((r) => r.role.key === "member");
  const out: PublicProfile = {
    slug: p.slug,
    name: p.displayName,
    avatarUrl: p.avatarUrl,
    branch: p.branch,
    academicYear: p.academicYear,
    bio: p.bio,
    skills: parseList(p.skills),
    interests: parseList(p.interests),
    githubUrl: p.githubUrl,
    xUrl: p.xUrl,
    isMember,
    isLead: p.user.roles.some((r) => r.role.key === "division_lead"),
    division: p.division ? { slug: p.division.slug, name: p.division.name } : null,
  };
  const isOwner = viewer?.id === p.userId;
  const canSee = isOwner || (!!viewer && viewer.isMember && viewer.perms.has("member.contact_view"));
  if (canSee) {
    const contact: { email?: string; phone?: string } = {};
    if (p.contactEmail && (p.showEmail || isOwner)) contact.email = p.contactEmail;
    if (p.contactPhone && (p.showPhone || isOwner)) contact.phone = p.contactPhone;
    if (contact.email || contact.phone) out.contact = contact;
  }
  return out;
}

export function profileCompletion(p: { displayName: string; avatarUrl: string | null; branch: string | null; academicYear: string | null; bio: string | null; skills: string; interests: string; githubUrl: string | null }) {
  const checks: [string, boolean][] = [
    ["Add a profile photo", !!p.avatarUrl],
    ["Set your branch", !!p.branch],
    ["Set your academic year", !!p.academicYear],
    ["Write a short bio", !!p.bio && p.bio.length > 20],
    ["Add your skills", parseList(p.skills).length > 0],
    ["Add technical interests", parseList(p.interests).length > 0],
    ["Link your GitHub", !!p.githubUrl],
  ];
  const done = checks.filter(([, ok]) => ok).length;
  return { percent: Math.round((done / checks.length) * 100), missing: checks.filter(([, ok]) => !ok).map(([l]) => l) };
}

export type DirectoryFilters = { q?: string; division?: string; branch?: string; year?: string; skill?: string; interest?: string; scope?: "members" | "all"; page?: number };
const PAGE = 24;

export async function listMembers(viewer: Viewer | null, f: DirectoryFilters) {
  const where: Prisma.ProfileWhereInput = {
    user: { accountStatus: "active", emailVerifiedAt: { not: null }, ...((f.scope ?? "members") === "members" ? { membershipStatus: "approved" } : {}) },
    isPublic: true,
  };
  const and: Prisma.ProfileWhereInput[] = [];
  if (f.q) and.push({ displayName: { contains: f.q, mode: "insensitive" } });
  if (f.division) and.push({ division: { slug: f.division } });
  if (f.branch) and.push({ branch: f.branch });
  if (f.year) and.push({ academicYear: f.year });
  if (f.skill) and.push({ OR: [{ skills: { contains: f.skill, mode: "insensitive" } }, { interests: { contains: f.skill, mode: "insensitive" } }] });
  if (f.interest) and.push({ interests: { contains: JSON.stringify(f.interest) } });
  if (and.length) where.AND = and;

  const page = Math.max(1, f.page ?? 1);
  const [rows, total] = await Promise.all([
    db.profile.findMany({
      where,
      include: profileInclude,
      orderBy: [{ user: { membershipStatus: "asc" } }, { displayName: "asc" }], // "approved" sorts before "none"
      skip: (page - 1) * PAGE,
      take: PAGE,
    }),
    db.profile.count({ where }),
  ]);
  return { items: rows.map((r) => serializeProfile(r, viewer)), total, page, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

export async function getMember(viewer: Viewer | null, slug: string) {
  const row = await db.profile.findUnique({ where: { slug }, include: { ...profileInclude, user: { select: { ...profileInclude.user.select, accountStatus: true, emailVerifiedAt: true } } } });
  if (!row || row.user.accountStatus !== "active" || !row.user.emailVerifiedAt) return null;
  const isOwner = viewer?.id === row.userId;
  if (!row.isPublic && !isOwner && !viewer?.isAdmin) return null;
  const [posts, teams] = await Promise.all([
    db.post.findMany({
      where: { authorId: row.userId, status: "published" },
      orderBy: { publishedAt: "desc" },
      take: 12,
      select: { slug: true, title: true, excerpt: true, publishedAt: true, category: { select: { name: true } } },
    }),
    db.teamMember.findMany({
      where: { userId: row.userId, team: { status: { not: "archived" } } },
      include: { team: { select: { slug: true, name: true, status: true, description: true } } },
    }),
  ]);
  return { profile: serializeProfile(row as ProfileRow, viewer), posts, teams: teams.map((t) => ({ ...t.team, role: t.role })) };
}
