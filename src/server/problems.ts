import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { type Viewer } from "@/lib/auth";
import { parseList } from "@/lib/utils";

// Read queries shared by the API routes and server components (no HTTP concerns here).

export type ProblemFilters = { q?: string; difficulty?: string; stage?: string; concept?: string; page?: number; take?: number };

export async function listProblems(viewer: Viewer | null, f: ProblemFilters) {
  const where: Prisma.ProblemWhereInput = { approval: "approved" };
  if (f.q) where.OR = [{ title: { contains: f.q, mode: "insensitive" } }, { description: { contains: f.q, mode: "insensitive" } }, { concepts: { contains: f.q, mode: "insensitive" } }, { skills: { contains: f.q, mode: "insensitive" } }];
  if (f.difficulty) where.difficulty = f.difficulty;
  if (f.stage) where.stage = f.stage;
  if (f.concept) where.concepts = { contains: `"${f.concept}"` };
  const take = f.take ?? 12;
  const page = Math.max(1, f.page ?? 1);
  const [rows, total] = await Promise.all([
    db.problem.findMany({
      where,
      // Active challenges first: stage desc runs submitted, open, interested, in_progress, completed (stage is free text).
      // ponytail: alphabetical, not a true lifecycle order; switch to a raw ORDER BY CASE if that ever matters.
      orderBy: [{ stage: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * take,
      take,
      include: { _count: { select: { interests: true, teams: true } }, saves: viewer ? { where: { userId: viewer.id } } : false, interests: viewer ? { where: { userId: viewer.id } } : false },
    }),
    db.problem.count({ where }),
  ]);
  return {
    items: rows.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      summary: p.description.length > 220 ? p.description.slice(0, 220).replace(/\s+\S*$/, "") + "…" : p.description,
      difficulty: p.difficulty,
      stage: p.stage,
      concepts: parseList(p.concepts),
      skills: parseList(p.skills),
      deadline: p.deadline,
      interested: p._count.interests,
      teams: p._count.teams,
      saved: Array.isArray(p.saves) && p.saves.length > 0,
      myInterest: Array.isArray(p.interests) && p.interests.length > 0,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / take)),
  };
}
export type ProblemCard = Awaited<ReturnType<typeof listProblems>>["items"][number];

export async function getProblem(viewer: Viewer | null, slug: string) {
  const p = await db.problem.findUnique({
    where: { slug },
    include: {
      suggestedBy: { select: { id: true, profile: { select: { displayName: true, slug: true } } } },
      _count: { select: { interests: true } },
      teams: { where: { status: { not: "archived" } }, select: { slug: true, name: true, status: true, _count: { select: { members: true } }, maxSize: true } },
      submissions: { include: { user: { select: { profile: { select: { displayName: true, slug: true } } } } }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!p) return null;
  const isOwner = viewer?.id === p.suggestedById;
  const isReviewer = !!viewer?.perms.has("problem.approve");
  if (p.approval !== "approved" && !isOwner && !isReviewer) return null;
  const [saved, interested] = viewer
    ? await Promise.all([db.problemSave.findUnique({ where: { problemId_userId: { problemId: p.id, userId: viewer.id } } }), db.problemInterest.findUnique({ where: { problemId_userId: { problemId: p.id, userId: viewer.id } } })])
    : [null, null];
  const myTeams = viewer?.isMember ? await db.teamMember.findMany({ where: { userId: viewer.id, team: { status: { not: "archived" } } }, include: { team: { select: { id: true, name: true } } } }) : [];
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    whyMatters: p.whyMatters,
    expectedOutcome: p.expectedOutcome,
    concepts: parseList(p.concepts),
    skills: parseList(p.skills),
    difficulty: p.difficulty,
    resources: p.resources,
    deadline: p.deadline,
    direction: p.direction,
    approval: p.approval,
    reviewNote: isOwner || isReviewer ? p.reviewNote : null,
    stage: p.stage,
    suggestedBy: { name: p.suggestedBy.profile?.displayName ?? "Member", slug: p.suggestedBy.profile?.slug ?? "" },
    interested: p._count.interests,
    teams: p.teams.map((t) => ({ slug: t.slug, name: t.name, status: t.status, members: t._count.members, maxSize: t.maxSize })),
    // Only accepted work is public; the submitter and reviewers also see pending/changes-requested entries.
    submissions: p.submissions
      .filter((s) => s.status === "accepted" || s.userId === viewer?.id || isReviewer)
      .map((s) => ({ id: s.id, by: s.user.profile?.displayName ?? "Member", slug: s.user.profile?.slug ?? "", repoUrl: s.repoUrl, demoUrl: s.demoUrl, summary: s.summary, status: s.status, reviewNote: s.userId === viewer?.id || isReviewer ? s.reviewNote : null, createdAt: s.createdAt, mine: s.userId === viewer?.id })),
    saved: !!saved,
    myInterest: !!interested,
    myTeams: myTeams.map((m) => m.team),
    isOwner,
  };
}
export type ProblemDoc = NonNullable<Awaited<ReturnType<typeof getProblem>>>;
