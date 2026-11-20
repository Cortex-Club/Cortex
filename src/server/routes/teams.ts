import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, type Viewer } from "@/lib/auth";
import { TEAM_STATUS } from "@/lib/constants";
import { appUrl, toList, uniqueSlug } from "@/lib/utils";
import { notifyUser } from "@/lib/email";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { body, need, ok, router } from "../core";
import { listTeams } from "../teams";

export const teams = router();

teams.get("/", async (c) => {
  const q = c.req.query();
  return c.json(await listTeams({ q: q.q, status: q.status, skill: q.skill, page: Number(q.page) || 1 }));
});

const optUrl = z.string().trim().max(300).transform((v) => (v === "" ? null : v)).refine((v) => v === null || /^https?:\/\//.test(v), "Use an http(s) link.").nullable().optional();
const teamSchema = z.object({
  name: z.string().trim().min(3, "Give the team a name.").max(80),
  description: z.string().trim().min(20, "Describe the team (20+ characters).").max(2000),
  objective: z.string().trim().max(1000).optional(),
  problemId: z.string().nullable().optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  positions: z.number().int().min(0).max(20).default(1),
  maxSize: z.number().int().min(2).max(20).default(5),
  repoUrl: optUrl,
  demoUrl: optUrl,
});

teams.post("/", async (c) => {
  const v = need(c, "team.create");
  await rateLimit(`team:${v.id}`, 5, 3600_000);
  const d = await body(c, teamSchema);
  if (d.problemId && !(await db.problem.findFirst({ where: { id: d.problemId, approval: "approved" } }))) throw new HttpError(422, "That challenge does not exist.", { problemId: "Choose an approved challenge." });
  const slug = await uniqueSlug(d.name, async (s) => !!(await db.team.findUnique({ where: { slug: s } })));
  const t = await db.team.create({
    data: { slug, name: d.name, description: d.description, objective: d.objective, problemId: d.problemId ?? null, skills: toList(d.skills), positions: Math.min(d.positions, d.maxSize - 1), maxSize: d.maxSize, repoUrl: d.repoUrl, demoUrl: d.demoUrl, creatorId: v.id, members: { create: { userId: v.id, role: "lead" } } },
  });
  if (d.problemId) await db.problem.updateMany({ where: { id: d.problemId, stage: { in: ["open", "interested"] } }, data: { stage: "in_progress" } });
  return ok(c, { id: t.id, slug: t.slug });
});

async function leadOf(teamId: string, v: Viewer) {
  const team = await db.team.findUnique({ where: { id: teamId }, include: { members: true } });
  if (!team) throw new HttpError(404, "Team not found.");
  const isLead = team.members.some((m) => m.userId === v.id && m.role === "lead");
  if (!isLead && !v.perms.has("team.moderate")) throw new HttpError(403, "Only the team lead can do that.");
  // A lead may archive their own team, but an archived team is frozen for everyone except moderators: no edits,
  // invites, role changes or removals, so a moderator's archive cannot be undone or worked around by the lead.
  if (team.status === "archived" && !v.perms.has("team.moderate")) throw new HttpError(403, "This team is archived. Ask a moderator to restore it.");
  return team;
}

teams.patch("/:id", async (c) => {
  const v = need(c, "team.collaborate");
  const team = await leadOf(c.req.param("id"), v);
  const d = await body(c, teamSchema.partial().extend({ status: z.enum(TEAM_STATUS).optional() }));
  const { skills, problemId, ...rest } = d;
  // Same rule as creating a team: only an approved challenge can be linked.
  if (problemId && !(await db.problem.findFirst({ where: { id: problemId, approval: "approved" } }))) throw new HttpError(422, "That challenge does not exist.", { problemId: "Choose an approved challenge." });
  await db.team.update({ where: { id: team.id }, data: { ...rest, ...(skills ? { skills: toList(skills) } : {}), ...(problemId !== undefined ? { problemId } : {}) } });
  if (d.status && d.status !== team.status) {
    const url = `${appUrl()}/teams/${team.slug}`;
    for (const m of team.members) if (m.userId !== v.id) void notifyUser(m.userId, "teams", "teamUpdate", (u) => ({ name: u.name, team: team.name, update: `Project status changed to “${d.status}”.`, url }), `team-status:${team.id}:${d.status}:${m.userId}`);
  }
  return ok(c);
});

// ── Requests & invitations ──
teams.post("/:id/requests", async (c) => {
  const v = need(c, "team.collaborate");
  await rateLimit(`teamreq:${v.id}`, 12, 3600_000);
  const { message } = await body(c, z.object({ message: z.string().trim().max(500).optional() }));
  const team = await db.team.findUnique({ where: { id: c.req.param("id") }, include: { members: true } });
  if (!team) throw new HttpError(404, "Team not found.");
  if (team.status !== "recruiting") throw new HttpError(409, "This team is not recruiting right now.");
  if (team.members.some((m) => m.userId === v.id)) throw new HttpError(409, "You are already in this team.");
  if (team.members.length >= team.maxSize) throw new HttpError(409, "This team is full.");
  if (await db.teamRequest.findFirst({ where: { teamId: team.id, userId: v.id, status: "pending" } })) throw new HttpError(409, "You already have a pending request or invitation for this team.");
  const r = await db.teamRequest.create({ data: { teamId: team.id, userId: v.id, type: "request", message, initiatedBy: v.id } });
  for (const lead of team.members.filter((m) => m.role === "lead"))
    void notifyUser(lead.userId, "teams", "teamJoinRequest", (u) => ({ name: u.name, requester: v.name, team: team.name, message, url: `${appUrl()}/teams/${team.slug}` }), `treq:${r.id}:${lead.userId}`);
  return ok(c, { id: r.id });
});

teams.post("/:id/invites", async (c) => {
  const v = need(c, "team.collaborate");
  const team = await leadOf(c.req.param("id"), v);
  const { slug } = await body(c, z.object({ slug: z.string().trim().min(1).max(80) }));
  const target = await db.profile.findUnique({ where: { slug }, include: { user: true } });
  if (!target || target.user.membershipStatus !== "approved" || target.user.accountStatus !== "active") throw new HttpError(404, "Only approved CORTEX members can be invited.");
  if (team.members.some((m) => m.userId === target.userId)) throw new HttpError(409, "That member is already in the team.");
  if (team.members.length >= team.maxSize) throw new HttpError(409, "This team is full.");
  if (await db.teamRequest.findFirst({ where: { teamId: team.id, userId: target.userId, status: "pending" } })) throw new HttpError(409, "There is already a pending request or invitation for that member.");
  const r = await db.teamRequest.create({ data: { teamId: team.id, userId: target.userId, type: "invite", initiatedBy: v.id } });
  void notifyUser(target.userId, "teams", "teamInvite", (u) => ({ name: u.name, inviter: v.name, team: team.name, url: `${appUrl()}/dashboard/teams` }), `tinv:${r.id}`);
  return ok(c, { id: r.id });
});

export const teamRequests = router();

teamRequests.post("/:id/decision", async (c) => {
  const v = need(c, "team.collaborate");
  const { accept } = await body(c, z.object({ accept: z.boolean() }));
  const r = await db.teamRequest.findUnique({ where: { id: c.req.param("id") }, include: { team: { include: { members: true } } } });
  if (!r || r.status !== "pending") throw new HttpError(404, "This request is no longer pending.");
  const team = r.team;
  // Requests are decided by the team lead; invitations are decided by the invitee.
  if (r.type === "request") {
    if (!team.members.some((m) => m.userId === v.id && m.role === "lead") && !v.perms.has("team.moderate")) throw new HttpError(403, "Only the team lead can decide join requests.");
  } else if (r.userId !== v.id) {
    throw new HttpError(403, "Only the invited member can answer this invitation.");
  }
  if (accept) {
    // Requests and invites still pending when the team was archived cannot be accepted (moderators excepted).
    if (team.status === "archived" && !v.perms.has("team.moderate")) throw new HttpError(409, "This team is archived and is not taking new members.");
    if (team.members.length >= team.maxSize) throw new HttpError(409, "The team is full.");
    await db.$transaction([
      db.teamMember.upsert({ where: { teamId_userId: { teamId: team.id, userId: r.userId } }, update: {}, create: { teamId: team.id, userId: r.userId } }),
      db.team.update({ where: { id: team.id }, data: { positions: Math.max(0, team.positions - 1) } }),
      db.teamRequest.update({ where: { id: r.id }, data: { status: "accepted", decidedById: v.id, decidedAt: new Date() } }),
    ]);
  } else {
    await db.teamRequest.update({ where: { id: r.id }, data: { status: "rejected", decidedById: v.id, decidedAt: new Date() } });
  }
  const url = `${appUrl()}/teams/${team.slug}`;
  if (r.type === "request") void notifyUser(r.userId, "teams", "teamRequestDecision", (u) => ({ name: u.name, team: team.name, accepted: accept, url }), `tdec:${r.id}`);
  else for (const lead of team.members.filter((m) => m.role === "lead")) void notifyUser(lead.userId, "teams", "teamUpdate", (u) => ({ name: u.name, team: team.name, update: `${v.name} ${accept ? "accepted" : "declined"} your invitation.`, url }), `tinvdec:${r.id}:${lead.userId}`);
  return ok(c);
});

teamRequests.delete("/:id", async (c) => {
  const v = need(c, "team.collaborate");
  const r = await db.teamRequest.findUnique({ where: { id: c.req.param("id") } });
  if (!r || r.status !== "pending" || r.initiatedBy !== v.id) throw new HttpError(404, "Nothing to cancel.");
  await db.teamRequest.update({ where: { id: r.id }, data: { status: "cancelled", decidedAt: new Date() } });
  return ok(c);
});

// ── Membership of a team ──
teams.delete("/:id/members/:userId", async (c) => {
  const v = need(c, "team.collaborate");
  const teamId = c.req.param("id");
  const userId = c.req.param("userId");
  const team = await db.team.findUnique({ where: { id: teamId }, include: { members: true } });
  if (!team) throw new HttpError(404, "Team not found.");
  const target = team.members.find((m) => m.userId === userId);
  if (!target) throw new HttpError(404, "That person is not in this team.");
  const self = userId === v.id;
  if (!self) await leadOf(teamId, v);
  if (target.role === "lead" && team.members.filter((m) => m.role === "lead").length === 1) throw new HttpError(409, "Assign another lead before the last lead leaves.");
  await db.teamMember.delete({ where: { teamId_userId: { teamId, userId } } });
  await db.team.update({ where: { id: teamId }, data: { positions: { increment: 1 } } });
  if (!self) void notifyUser(userId, "teams", "teamUpdate", (u) => ({ name: u.name, team: team.name, update: "You were removed from the team.", url: `${appUrl()}/teams` }), `tremove:${teamId}:${userId}:${Date.now()}`);
  return ok(c);
});

teams.patch("/:id/members/:userId", async (c) => {
  const v = need(c, "team.collaborate");
  const team = await leadOf(c.req.param("id"), v);
  const { role } = await body(c, z.object({ role: z.string().trim().min(2).max(30) }));
  const userId = c.req.param("userId");
  const target = team.members.find((m) => m.userId === userId);
  if (!target) throw new HttpError(404, "That person is not in this team.");
  if (target.role === "lead" && role !== "lead" && team.members.filter((m) => m.role === "lead").length === 1) throw new HttpError(409, "A team needs at least one lead.");
  await db.teamMember.update({ where: { teamId_userId: { teamId: team.id, userId } }, data: { role } });
  return ok(c);
});

// ── Moderation ──
export const adminTeams = router();
adminTeams.post("/:id/archive", async (c) => {
  const v = need(c, "team.moderate");
  const t = await db.team.update({ where: { id: c.req.param("id") }, data: { status: "archived" } }).catch(() => null);
  if (!t) throw new HttpError(404, "Team not found.");
  await audit(v.id, "team.moderate", { type: "team", id: t.id }, { action: "archive", name: t.name });
  return ok(c);
});

