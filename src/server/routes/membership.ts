import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, grantRole, revokeRole } from "@/lib/auth";
import { sendTemplate } from "@/lib/email";
import { audit } from "@/lib/audit";
import { parseJson, parseList, toList } from "@/lib/utils";
import { getSetting } from "@/server/site";
import { rateLimit } from "@/lib/rate-limit";
import { body, need, ok, router } from "../core";

export const membership = router();

const url = (hosts: string[]) =>
  z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === "" ? null : v))
    .refine((v) => {
      if (v === null) return true;
      try {
        return hosts.includes(new URL(v).hostname.replace(/^www\./, ""));
      } catch {
        return false;
      }
    }, "Enter a full profile URL (https://…).")
    .nullable()
    .optional();

const applicationSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100),
  branch: z.string().trim().min(1, "Select your branch.").max(60),
  academicYear: z.string().trim().min(1, "Select your academic year.").max(40),
  collegeEmail: z.string().trim().max(200).transform((v) => (v === "" ? null : v)).refine((v) => v === null || /^\S+@\S+\.\S+$/.test(v), "Enter a valid email.").nullable().optional(),
  interests: z.array(z.string().trim().min(1).max(40)).min(1, "Add at least one interest.").max(20),
  skills: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  preferredDivisionId: z.string().nullable().optional(),
  githubUrl: url(["github.com"]),
  xUrl: url(["x.com", "twitter.com"]),
  experience: z.string().trim().max(2000).optional(),
  motivation: z.string().trim().min(30, "Tell us a little more (at least 30 characters).").max(2000),
  answers: z.record(z.string(), z.string().max(2000)).default({}),
});

membership.get("/", async (c) => {
  const v = c.get("viewer");
  if (!v) return c.json({ status: "none", application: null });
  const app = await db.membershipApplication.findFirst({ where: { userId: v.id }, orderBy: { createdAt: "desc" } });
  return c.json({
    status: v.membership,
    application: app && { id: app.id, status: app.status, createdAt: app.createdAt, decidedAt: app.decidedAt, reviewNote: app.status === "rejected" ? app.reviewNote : null },
  });
});

membership.post("/", async (c) => {
  const v = need(c, "profile.edit_own"); // requires a verified, active account
  await rateLimit(`membership-apply:${v.id}`, 5, 60 * 60_000, "Too many application attempts. Please try again later.");
  if (!(await getSetting("join")).applicationsOpen) throw new HttpError(409, "Membership applications are closed. A new window opens after a session ends as third-year members move into fourth year, or when a Community position becomes vacant. Selection includes auditions.");
  if (v.membership === "pending") throw new HttpError(409, "You already have an application under review.");
  if (v.membership === "approved") throw new HttpError(409, "You are already a CORTEX member.");
  const d = await body(c, applicationSchema);

  const extra = await db.applicationField.findMany({ where: { active: true } });
  const fields: Record<string, string> = {};
  for (const f of extra) {
    const val = (d.answers[f.key] ?? "").trim();
    if (f.required && !val) throw new HttpError(422, "Please check the highlighted fields.", { [`answers.${f.key}`]: `${f.label} is required.` });
    if (f.type === "select" && val && !parseList(f.options).includes(val)) throw new HttpError(422, "Please check the highlighted fields.", { [`answers.${f.key}`]: "Choose one of the options." });
    if (val) fields[f.key] = val;
  }
  if (d.preferredDivisionId && !(await db.division.findUnique({ where: { id: d.preferredDivisionId } }))) throw new HttpError(422, "Unknown division.", { preferredDivisionId: "Pick one of the listed divisions." });

  const { interests, skills, answers: _a, ...rest } = d;
  void _a;
  await db.$transaction([
    db.membershipApplication.create({ data: { ...rest, userId: v.id, interests: toList(interests), skills: toList(skills), answers: JSON.stringify(fields) } }),
    db.user.update({ where: { id: v.id }, data: { membershipStatus: "pending" } }),
  ]);
  sendTemplate(v.email, "applicationReceived", { name: v.name });
  return ok(c);
});

/** Public config the application form renders from (core fields are fixed; extra fields are admin-managed). */
membership.get("/form", async (c) => {
  const [fields, divisions] = await Promise.all([
    db.applicationField.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    db.division.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  return c.json({ fields: fields.map((f) => ({ key: f.key, label: f.label, help: f.help, type: f.type, options: parseList(f.options), required: f.required })), divisions });
});

// ── Decision logic (called by the admin router after its own permission check) ──
export async function decideApplication(actorId: string, applicationId: string, decision: "approve" | "reject", note?: string | null) {
  const app = await db.membershipApplication.findUnique({ where: { id: applicationId }, include: { user: { include: { profile: true } } } });
  if (!app) throw new HttpError(404, "Application not found.");
  if (app.status !== "pending") throw new HttpError(409, `This application was already ${app.status}.`);
  const approved = decision === "approve";

  await db.$transaction([
    db.membershipApplication.update({ where: { id: app.id }, data: { status: approved ? "approved" : "rejected", reviewerId: actorId, reviewNote: note ?? null, decidedAt: new Date() } }),
    db.user.update({ where: { id: app.userId }, data: { membershipStatus: approved ? "approved" : "rejected" } }),
    ...(approved && app.user.profile
      ? [
          db.profile.update({
            where: { id: app.user.profile.id },
            data: {
              branch: app.user.profile.branch ?? app.branch,
              academicYear: app.user.profile.academicYear ?? app.academicYear,
              githubUrl: app.user.profile.githubUrl ?? app.githubUrl,
              xUrl: app.user.profile.xUrl ?? app.xUrl,
              skills: parseList(app.user.profile.skills).length ? app.user.profile.skills : app.skills,
              interests: parseList(app.user.profile.interests).length ? app.user.profile.interests : app.interests,
              divisionId: app.user.profile.divisionId ?? app.preferredDivisionId,
            },
          }),
        ]
      : []),
  ]);
  if (approved) {
    await grantRole(app.userId, "member", { by: actorId }); // legacy capability role
    await grantRole(app.userId, "associate", { by: actorId });
  } else {
    await revokeRole(app.userId, "member");
    await revokeRole(app.userId, "associate");
  }

  await audit(actorId, approved ? "membership.approve" : "membership.reject", { type: "application", id: app.id }, { userId: app.userId, note: note ?? null });
  sendTemplate(app.user.email, "applicationDecision", { name: app.user.profile?.displayName ?? app.fullName, approved, note }, `app-decision:${app.id}`);
}

export const appAnswers = (raw: string) => parseJson<Record<string, string>>(raw, {});
