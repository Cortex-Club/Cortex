import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/auth";
import { DIFFICULTY } from "@/lib/constants";
import { toList, uniqueSlug } from "@/lib/utils";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { body, need, ok, router, viewerOf } from "../core";
import { listProblems } from "../problems";

export const problems = router();

problems.get("/", async (c) => {
  const q = c.req.query();
  return c.json(await listProblems(viewerOf(c), { q: q.q, difficulty: q.difficulty, stage: q.stage, concept: q.concept, page: Number(q.page) || 1 }));
});

/** Exact host or a subdomain of it: "evilgithub.com" must not pass as "github.com". */
export const hostMatches = (url: string, host: string) => {
  const h = new URL(url).hostname.replace(/^www\./, "");
  return h === host || h.endsWith(`.${host}`);
};
const httpsUrl = (host?: string) => z.string().trim().url("Enter a full URL.").refine((u) => /^https?:\/\//.test(u) && (!host || hostMatches(u, host)), host ? `Use a ${host} link.` : "Use an http(s) link.");

export const problemSchema = z.object({
  title: z.string().trim().min(6, "Give the problem a clear title.").max(160),
  description: z.string().trim().min(40, "Describe the problem in a bit more detail.").max(6000),
  whyMatters: z.string().trim().max(2000).optional(),
  expectedOutcome: z.string().trim().max(2000).optional(),
  concepts: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  skills: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  difficulty: z.enum(DIFFICULTY),
  resources: z.string().trim().max(2000).optional(),
  deadline: z.string().trim().optional().nullable().refine((v) => !v || !Number.isNaN(Date.parse(v)), "Enter a valid date."),
  direction: z.string().trim().max(2000).optional(),
});

problems.post("/", async (c) => {
  const v = need(c, "problem.suggest");
  await rateLimit(`problem:${v.id}`, 6, 3600_000);
  const d = await body(c, problemSchema);
  const slug = await uniqueSlug(d.title, async (s) => !!(await db.problem.findUnique({ where: { slug: s } })));
  const autoApprove = v.perms.has("problem.approve"); // administrators' own suggestions skip the queue
  const p = await db.problem.create({
    data: { ...d, slug, concepts: toList(d.concepts), skills: toList(d.skills), deadline: d.deadline ? new Date(d.deadline) : null, suggestedById: v.id, approval: autoApprove ? "approved" : "pending" },
  });
  return ok(c, { id: p.id, slug: p.slug, approval: p.approval });
});

problems.post("/:id/interest", async (c) => {
  const v = need(c, "problem.participate");
  const id = c.req.param("id");
  const p = await db.problem.findFirst({ where: { id, approval: "approved" } });
  if (!p) throw new HttpError(404, "Challenge not found.");
  const key = { problemId_userId: { problemId: id, userId: v.id } };
  const had = await db.problemInterest.findUnique({ where: key });
  if (had) await db.problemInterest.delete({ where: key });
  else await db.problemInterest.create({ data: { problemId: id, userId: v.id } });
  const count = await db.problemInterest.count({ where: { problemId: id } });
  // Lifecycle: open ⇄ interested follows interest count; later stages are never rolled back automatically.
  if (p.stage === "open" && count > 0) await db.problem.update({ where: { id }, data: { stage: "interested" } });
  if (p.stage === "interested" && count === 0) await db.problem.update({ where: { id }, data: { stage: "open" } });
  return ok(c, { interested: !had, count });
});

problems.post("/:id/save", async (c) => {
  const v = need(c, "library.save");
  const id = c.req.param("id");
  if (!(await db.problem.findFirst({ where: { id, approval: "approved" } }))) throw new HttpError(404, "Challenge not found.");
  const key = { problemId_userId: { problemId: id, userId: v.id } };
  const had = await db.problemSave.findUnique({ where: key });
  if (had) await db.problemSave.delete({ where: key });
  else await db.problemSave.create({ data: { problemId: id, userId: v.id } });
  return ok(c, { saved: !had });
});

/** A participant who has expressed interest starts work → In progress. */
problems.post("/:id/start", async (c) => {
  const v = need(c, "problem.participate");
  const id = c.req.param("id");
  const p = await db.problem.findFirst({ where: { id, approval: "approved" } });
  if (!p) throw new HttpError(404, "Challenge not found.");
  await db.problemInterest.upsert({ where: { problemId_userId: { problemId: id, userId: v.id } }, update: {}, create: { problemId: id, userId: v.id } });
  if (p.stage === "open" || p.stage === "interested") await db.problem.update({ where: { id }, data: { stage: "in_progress" } });
  return ok(c);
});

problems.post("/:id/submissions", async (c) => {
  const v = need(c, "problem.participate");
  await rateLimit(`submit:${v.id}`, 10, 3600_000);
  const id = c.req.param("id");
  const p = await db.problem.findFirst({ where: { id, approval: "approved" } });
  if (!p) throw new HttpError(404, "Challenge not found.");
  if (p.stage === "completed") throw new HttpError(409, "This challenge is already completed.");
  const d = await body(c, z.object({ repoUrl: httpsUrl("github.com"), demoUrl: httpsUrl().nullable().optional().or(z.literal("").transform(() => null)), summary: z.string().trim().min(20, "Describe what you built (20+ characters).").max(3000), teamId: z.string().nullable().optional() }));
  if (d.teamId && !(await db.teamMember.findUnique({ where: { teamId_userId: { teamId: d.teamId, userId: v.id } } }))) throw new HttpError(403, "You can only submit on behalf of a team you belong to.");
  const s = await db.problemSubmission.create({ data: { problemId: id, userId: v.id, teamId: d.teamId ?? null, repoUrl: d.repoUrl, demoUrl: d.demoUrl ?? null, summary: d.summary } });
  await db.problem.update({ where: { id }, data: { stage: "submitted" } });
  return ok(c, { id: s.id });
});

// ── Moderation / review ──
export const adminProblems = router();

adminProblems.get("/", async (c) => {
  need(c, "problem.approve");
  const rows = await db.problem.findMany({ orderBy: [{ approval: "asc" }, { createdAt: "desc" }], include: { suggestedBy: { select: { profile: { select: { displayName: true } } } }, _count: { select: { submissions: true, interests: true } } } });
  return c.json({ items: rows.map((p) => ({ id: p.id, slug: p.slug, title: p.title, approval: p.approval, stage: p.stage, difficulty: p.difficulty, by: p.suggestedBy.profile?.displayName ?? "Member", submissions: p._count.submissions, interested: p._count.interests, createdAt: p.createdAt })) });
});

adminProblems.post("/:id/decision", async (c) => {
  const v = need(c, "problem.approve");
  const d = await body(c, z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(500).optional() }));
  const p = await db.problem.update({ where: { id: c.req.param("id") }, data: { approval: d.decision === "approve" ? "approved" : "rejected", reviewNote: d.note ?? null } }).catch(() => null);
  if (!p) throw new HttpError(404, "Challenge not found.");
  await audit(v.id, d.decision === "approve" ? "problem.approve" : "problem.reject", { type: "problem", id: p.id }, { title: p.title, note: d.note });
  return ok(c);
});

adminProblems.post("/:id/stage", async (c) => {
  const v = need(c, "problem.approve");
  const d = await body(c, z.object({ stage: z.enum(["open", "interested", "in_progress", "submitted", "completed"]) }));
  const p = await db.problem.update({ where: { id: c.req.param("id") }, data: { stage: d.stage } }).catch(() => null);
  if (!p) throw new HttpError(404, "Challenge not found.");
  await audit(v.id, "problem.stage", { type: "problem", id: p.id }, { stage: d.stage });
  return ok(c);
});

adminProblems.post("/submissions/:id/review", async (c) => {
  const v = need(c, "problem.approve");
  const d = await body(c, z.object({ status: z.enum(["accepted", "changes_requested", "submitted"]), note: z.string().trim().max(800).optional(), complete: z.boolean().default(false) }));
  const s = await db.problemSubmission.update({ where: { id: c.req.param("id") }, data: { status: d.status, reviewNote: d.note ?? null, reviewerId: v.id } }).catch(() => null);
  if (!s) throw new HttpError(404, "Submission not found.");
  if (d.status === "accepted" && d.complete) await db.problem.update({ where: { id: s.problemId }, data: { stage: "completed" } });
  if (d.status === "changes_requested") await db.problem.update({ where: { id: s.problemId }, data: { stage: "in_progress" } });
  await audit(v.id, "submission.review", { type: "submission", id: s.id }, { status: d.status });
  return ok(c);
});
