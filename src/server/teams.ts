import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { type Viewer } from "@/lib/auth";
import { parseList } from "@/lib/utils";

// Read queries shared by the API routes and server components (no HTTP concerns here).

export type TeamFilters = { q?: string; status?: string; skill?: string; problem?: string; page?: number; take?: number };

export async function listTeams(f: TeamFilters) {
  const where: Prisma.TeamWhereInput = { status: f.status ? f.status : { not: "archived" } };
  if (f.q) where.OR = [{ name: { contains: f.q, mode: "insensitive" } }, { description: { contains: f.q, mode: "insensitive" } }, { objective: { contains: f.q, mode: "insensitive" } }];
  if (f.skill) where.skills = { contains: f.skill, mode: "insensitive" };
  if (f.problem) where.problem = { slug: f.problem };
  const take = f.take ?? 12;
  const page = Math.max(1, f.page ?? 1);
  const [rows, total] = await Promise.all([
    db.team.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * take, take, include: { _count: { select: { members: true } }, problem: { select: { slug: true, title: true } } } }),
    db.team.count({ where }),
  ]);
  return {
    items: rows.map((t) => ({ id: t.id, slug: t.slug, name: t.name, description: t.description, status: t.status, skills: parseList(t.skills), positions: t.positions, maxSize: t.maxSize, members: t._count.members, problem: t.problem })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / take)),
  };
}

export async function getTeam(viewer: Viewer | null, slug: string) {
  const t = await db.team.findUnique({
    where: { slug },
    include: {
      problem: { select: { slug: true, title: true } },
      members: { include: { user: { select: { profile: { select: { displayName: true, slug: true, avatarUrl: true, branch: true } }, roles: { include: { role: true } } } } }, orderBy: { joinedAt: "asc" } },
    },
  });
  if (!t) return null;
  const mine = viewer ? t.members.find((m) => m.userId === viewer.id) : undefined;
  const isLead = mine?.role === "lead";
  const canManage = isLead || !!viewer?.perms.has("team.moderate");
  const [pending, myRequest] = await Promise.all([
    canManage ? db.teamRequest.findMany({ where: { teamId: t.id, status: "pending" }, include: { user: { select: { profile: { select: { displayName: true, slug: true } } } } }, orderBy: { createdAt: "asc" } }) : Promise.resolve([]),
    viewer ? db.teamRequest.findFirst({ where: { teamId: t.id, userId: viewer.id, status: "pending" } }) : Promise.resolve(null),
  ]);
  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    description: t.description,
    objective: t.objective,
    skills: parseList(t.skills),
    positions: t.positions,
    maxSize: t.maxSize,
    status: t.status,
    repoUrl: t.repoUrl,
    demoUrl: t.demoUrl,
    problem: t.problem,
    members: t.members.map((m) => ({ userId: m.userId, role: m.role, name: m.user.profile?.displayName ?? "Member", slug: m.user.profile?.slug ?? "", avatarUrl: m.user.profile?.avatarUrl ?? null, branch: m.user.profile?.branch ?? null })),
    isMember: !!mine,
    isLead,
    canManage,
    myRequest: myRequest && { id: myRequest.id, type: myRequest.type },
    pending: pending.map((r) => ({ id: r.id, type: r.type, message: r.message, name: r.user.profile?.displayName ?? "Member", slug: r.user.profile?.slug ?? "", userId: r.userId })),
  };
}
export type TeamDoc = NonNullable<Awaited<ReturnType<typeof getTeam>>>;
