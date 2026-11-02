import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError, grantRole, revokeRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notifyUser, sendTemplate } from "@/lib/email";
import { parseList, slugify, toList, uniqueSlug } from "@/lib/utils";
import { body, need, ok, router } from "../core";
import { decideApplication, appAnswers } from "./membership";
import { UPLOAD_DIR } from "./me";
import { SETTING_DEFAULTS } from "../site";

export const admin = router();

// ───────────── Overview ─────────────
admin.get("/stats", async (c) => {
  need(c, "user.manage");
  const [users, members, pending, posts, reports, problems, teams, emailsFailed] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { membershipStatus: "approved" } }),
    db.membershipApplication.count({ where: { status: "pending" } }),
    db.post.count({ where: { status: "published" } }),
    db.report.count({ where: { status: "open" } }),
    db.problem.count({ where: { approval: "pending" } }),
    db.team.count({ where: { status: { not: "archived" } } }),
    db.emailOutbox.count({ where: { status: "failed" } }),
  ]);
  return c.json({ users, members, pending, posts, reports, problems, teams, emailsFailed });
});

// ───────────── Users, roles, divisions ─────────────
admin.get("/users", async (c) => {
  need(c, "user.manage");
  const q = c.req.query();
  const where: Prisma.UserWhereInput = {};
  if (q.q) where.OR = [{ email: { contains: q.q } }, { profile: { displayName: { contains: q.q } } }];
  if (q.membership) where.membershipStatus = q.membership;
  if (q.status) where.accountStatus = q.status;
  if (q.role) where.roles = { some: { role: { key: q.role } } };
  const page = Math.max(1, Number(q.page) || 1);
  const [rows, total] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25, include: { profile: true, roles: { include: { role: true, division: true } } } }),
    db.user.count({ where }),
  ]);
  return c.json({
    total,
    page,
    pages: Math.max(1, Math.ceil(total / 25)),
    items: rows.map((u) => ({ id: u.id, email: u.email, name: u.profile?.displayName, slug: u.profile?.slug, verified: !!u.emailVerifiedAt, status: u.accountStatus, membership: u.membershipStatus, createdAt: u.createdAt, roles: u.roles.map((r) => ({ key: r.role.key, division: r.division?.name ?? null })) })),
  });
});

admin.post("/users/:id/status", async (c) => {
  const v = need(c, "user.manage");
  const id = c.req.param("id");
  const d = await body(c, z.object({ action: z.enum(["suspend", "restore"]), reason: z.string().trim().max(500).optional() }));
  if (id === v.id) throw new HttpError(409, "You cannot change your own account status.");
  const target = await db.user.findUnique({ where: { id }, include: { profile: true } });
  if (!target) throw new HttpError(404, "User not found.");
  await db.user.update({ where: { id }, data: { accountStatus: d.action === "suspend" ? "suspended" : "active" } });
  if (d.action === "suspend") await db.session.deleteMany({ where: { userId: id } });
  await audit(v.id, d.action === "suspend" ? "user.suspend" : "user.restore", { type: "user", id }, { reason: d.reason });
  // Transactional notice, sent regardless of notification preferences (it concerns the account itself)
  sendTemplate(target.email, "moderationAction", { name: target.profile?.displayName ?? "there", subject: d.action === "suspend" ? "Your CORTEX account has been restricted" : "Your CORTEX account has been restored", message: d.action === "suspend" ? `Your account was restricted by an administrator.${d.reason ? ` Reason: ${d.reason}` : ""}` : "Your account access has been restored." }, `acct:${id}:${d.action}:${Date.now()}`);
  return ok(c);
});

admin.post("/users/:id/roles", async (c) => {
  const v = need(c, "role.assign");
  const id = c.req.param("id");
  const d = await body(c, z.object({ action: z.enum(["grant", "revoke"]), role: z.string().min(1), divisionId: z.string().nullable().optional() }));
  const target = await db.user.findUnique({ where: { id } });
  if (!target) throw new HttpError(404, "User not found.");
  if (d.role === "user") throw new HttpError(422, "The base user role cannot be changed.");
  if (d.role === "member") throw new HttpError(422, "Membership is managed through applications. Use the membership controls.");
  if (d.role === "division_lead") {
    if (!d.divisionId || !(await db.division.findUnique({ where: { id: d.divisionId } }))) throw new HttpError(422, "Choose a division for the lead role.");
    if (d.action === "grant" && target.membershipStatus !== "approved") throw new HttpError(409, "Only approved CORTEX members can become division leads.");
  }
  if (d.action === "revoke" && d.role === "admin" && id === v.id) throw new HttpError(409, "You cannot revoke your own administrator role.");
  if (d.action === "grant") await grantRole(id, d.role, { divisionId: d.role === "division_lead" ? d.divisionId : null, by: v.id });
  else await revokeRole(id, d.role, d.role === "division_lead" ? d.divisionId : undefined);
  await audit(v.id, d.action === "grant" ? "role.grant" : "role.revoke", { type: "user", id }, { role: d.role, divisionId: d.divisionId ?? null });
  return ok(c);
});

admin.post("/users/:id/membership/revoke", async (c) => {
  const v = need(c, "membership.review");
  const id = c.req.param("id");
  const { reason } = await body(c, z.object({ reason: z.string().trim().max(500).optional() }));
  const u = await db.user.findUnique({ where: { id } });
  if (!u || u.membershipStatus !== "approved") throw new HttpError(404, "That user is not an approved member.");
  await db.user.update({ where: { id }, data: { membershipStatus: "none" } });
  await revokeRole(id, "member");
  await revokeRole(id, "division_lead");
  await audit(v.id, "membership.revoke", { type: "user", id }, { reason });
  return ok(c);
});

admin.patch("/divisions/:id", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, z.object({ name: z.string().trim().min(2).max(60), tagline: z.string().trim().max(120).nullable().optional(), description: z.string().trim().max(1500).nullable().optional() }));
  const div = await db.division.update({ where: { id: c.req.param("id") }, data: d }).catch(() => null);
  if (!div) throw new HttpError(404, "Division not found.");
  await audit(v.id, "division.update", { type: "division", id: div.id }, { name: div.name });
  return ok(c);
});

// ───────────── Membership applications ─────────────
admin.get("/applications", async (c) => {
  need(c, "membership.review");
  const status = c.req.query("status");
  const rows = await db.membershipApplication.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: { user: { select: { email: true, profile: { select: { slug: true } } } } },
    take: 200,
  });
  const divisions = new Map((await db.division.findMany()).map((d) => [d.id, d.name]));
  return c.json({
    items: rows.map((a) => ({ id: a.id, status: a.status, fullName: a.fullName, email: a.user.email, slug: a.user.profile?.slug, branch: a.branch, academicYear: a.academicYear, collegeEmail: a.collegeEmail, interests: parseList(a.interests), skills: parseList(a.skills), preferredDivision: a.preferredDivisionId ? divisions.get(a.preferredDivisionId) ?? null : null, githubUrl: a.githubUrl, xUrl: a.xUrl, experience: a.experience, motivation: a.motivation, answers: appAnswers(a.answers), reviewNote: a.reviewNote, createdAt: a.createdAt, decidedAt: a.decidedAt })),
  });
});

admin.post("/applications/:id/decision", async (c) => {
  const v = need(c, "membership.review");
  const d = await body(c, z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(500).optional() }));
  await decideApplication(v.id, c.req.param("id"), d.decision, d.note);
  return ok(c);
});

const fieldSchema = z.object({ key: z.string().trim().regex(/^[a-z][a-z0-9_]{1,30}$/, "Lowercase letters, numbers and underscores."), label: z.string().trim().min(2).max(120), help: z.string().trim().max(200).nullable().optional(), type: z.enum(["text", "textarea", "select"]), options: z.array(z.string().trim().min(1)).default([]), required: z.boolean().default(false), active: z.boolean().default(true), sortOrder: z.number().int().default(0) });
admin.get("/application-fields", async (c) => {
  need(c, "settings.manage");
  const rows = await db.applicationField.findMany({ orderBy: { sortOrder: "asc" } });
  return c.json({ items: rows.map((f) => ({ ...f, options: parseList(f.options) })) });
});
admin.post("/application-fields", async (c) => {
  const v = need(c, "settings.manage");
  const d = await body(c, fieldSchema);
  if (await db.applicationField.findUnique({ where: { key: d.key } })) throw new HttpError(409, "That key is already in use.", { key: "Already in use." });
  await db.applicationField.create({ data: { ...d, options: toList(d.options) } });
  await audit(v.id, "application_field.change", { type: "application_field", id: d.key }, { op: "create" });
  return ok(c);
});
admin.put("/application-fields/:id", async (c) => {
  const v = need(c, "settings.manage");
  const d = await body(c, fieldSchema.omit({ key: true }));
  const f = await db.applicationField.update({ where: { id: c.req.param("id") }, data: { ...d, options: toList(d.options) } }).catch(() => null);
  if (!f) throw new HttpError(404, "Field not found.");
  await audit(v.id, "application_field.change", { type: "application_field", id: f.key }, { op: "update" });
  return ok(c);
});
admin.delete("/application-fields/:id", async (c) => {
  const v = need(c, "settings.manage");
  // Deactivate rather than delete so historic answers stay interpretable
  const f = await db.applicationField.update({ where: { id: c.req.param("id") }, data: { active: false } }).catch(() => null);
  if (!f) throw new HttpError(404, "Field not found.");
  await audit(v.id, "application_field.change", { type: "application_field", id: f.key }, { op: "deactivate" });
  return ok(c);
});

// ───────────── Content moderation ─────────────
admin.get("/posts", async (c) => {
  need(c, "blog.moderate");
  const status = c.req.query("status");
  const rows = await db.post.findMany({ where: status ? { status } : {}, orderBy: { updatedAt: "desc" }, take: 200, include: { author: { select: { profile: { select: { displayName: true } } } }, _count: { select: { comments: true } } } });
  return c.json({ items: rows.map((p) => ({ id: p.id, slug: p.slug, title: p.title, status: p.status, featured: p.featured, author: p.author.profile?.displayName ?? "Member", comments: p._count.comments, updatedAt: p.updatedAt, removedReason: p.removedReason })) });
});

admin.post("/posts/:id/moderate", async (c) => {
  const v = need(c, "blog.moderate");
  const d = await body(c, z.object({ action: z.enum(["remove", "restore", "feature", "unfeature"]), reason: z.string().trim().max(500).optional() }));
  const post = await db.post.findUnique({ where: { id: c.req.param("id") } });
  if (!post) throw new HttpError(404, "Article not found.");
  if (d.action === "remove") {
    if (!d.reason) throw new HttpError(422, "Give a reason so the author understands.", { reason: "Required." });
    await db.post.update({ where: { id: post.id }, data: { status: "removed", removedReason: d.reason, featured: false } });
    await audit(v.id, "post.remove", { type: "post", id: post.id }, { reason: d.reason });
    void notifyUser(post.authorId, "moderation", "moderationAction", (u) => ({ name: u.name, subject: "Your article was removed", message: `“${post.title}” was removed by a moderator. Reason: ${d.reason}` }), `modpost:${post.id}:${Date.now()}`);
  } else if (d.action === "restore") {
    await db.post.update({ where: { id: post.id }, data: { status: "published", removedReason: null, publishedAt: post.publishedAt ?? new Date() } });
    await audit(v.id, "post.restore", { type: "post", id: post.id });
  } else {
    if (post.status !== "published") throw new HttpError(409, "Only published articles can be featured.");
    await db.post.update({ where: { id: post.id }, data: { featured: d.action === "feature" } });
    await audit(v.id, "post.feature", { type: "post", id: post.id }, { featured: d.action === "feature" });
  }
  return ok(c);
});

admin.post("/comments/:id/moderate", async (c) => {
  const v = need(c, "discussion.moderate");
  const d = await body(c, z.object({ action: z.enum(["hide", "remove", "restore"]), reason: z.string().trim().max(500).optional() }));
  const cm = await db.comment.findUnique({ where: { id: c.req.param("id") }, include: { post: true } });
  if (!cm) throw new HttpError(404, "Comment not found.");
  const status = d.action === "hide" ? "hidden" : d.action === "remove" ? "removed" : "visible";
  await db.comment.update({ where: { id: cm.id }, data: { status } });
  await audit(v.id, d.action === "hide" ? "comment.hide" : d.action === "remove" ? "comment.remove" : "comment.restore", { type: "comment", id: cm.id }, { reason: d.reason });
  if (d.action !== "restore") void notifyUser(cm.authorId, "moderation", "moderationAction", (u) => ({ name: u.name, subject: "Your comment was moderated", message: `Your comment on “${cm.post.title}” was ${status}${d.reason ? `. Reason: ${d.reason}` : "."}` }), `modcm:${cm.id}:${status}`);
  return ok(c);
});

admin.get("/reports", async (c) => {
  need(c, "discussion.moderate");
  const status = c.req.query("status") ?? "open";
  const rows = await db.report.findMany({ where: { status }, orderBy: { createdAt: "desc" }, take: 200, include: { reporter: { select: { profile: { select: { displayName: true } } } } } });
  const items = await Promise.all(
    rows.map(async (r) => {
      let preview = "";
      let postSlug: string | null = null;
      if (r.targetType === "post") {
        const p = await db.post.findUnique({ where: { id: r.targetId }, select: { title: true, slug: true } });
        preview = p?.title ?? "(deleted)";
        postSlug = p?.slug ?? null;
      } else {
        const cm = await db.comment.findUnique({ where: { id: r.targetId }, select: { body: true, post: { select: { slug: true } } } });
        preview = cm?.body.slice(0, 200) ?? "(deleted)";
        postSlug = cm?.post.slug ?? null;
      }
      return { id: r.id, targetType: r.targetType, targetId: r.targetId, reason: r.reason, details: r.details, status: r.status, reporter: r.reporter.profile?.displayName ?? "Member", createdAt: r.createdAt, preview, postSlug };
    }),
  );
  return c.json({ items });
});

admin.post("/reports/:id/resolve", async (c) => {
  const v = need(c, "discussion.moderate");
  const d = await body(c, z.object({ action: z.enum(["dismiss", "hide", "remove"]), note: z.string().trim().max(500).optional() }));
  const r = await db.report.findUnique({ where: { id: c.req.param("id") } });
  if (!r) throw new HttpError(404, "Report not found.");
  if (d.action !== "dismiss") {
    if (r.targetType === "comment") {
      await db.comment.update({ where: { id: r.targetId }, data: { status: d.action === "hide" ? "hidden" : "removed" } }).catch(() => {});
    } else {
      if (!v.perms.has("blog.moderate")) throw new HttpError(403, "You do not have permission to remove articles.");
      await db.post.update({ where: { id: r.targetId }, data: { status: "removed", removedReason: d.note || "Removed after a report", featured: false } }).catch(() => {});
    }
  }
  await db.report.updateMany({ where: { targetType: r.targetType, targetId: r.targetId, status: "open" }, data: { status: d.action === "dismiss" ? "dismissed" : "actioned", resolvedById: v.id, resolution: d.note, resolvedAt: new Date() } });
  await audit(v.id, "report.resolve", { type: r.targetType, id: r.targetId }, { action: d.action, note: d.note });
  return ok(c);
});

// ───────────── Taxonomy ─────────────
admin.get("/taxonomy", async (c) => {
  need(c, "taxonomy.manage");
  const [categories, tags] = await Promise.all([
    db.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { posts: true } } } }),
    db.tag.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { posts: true } } } }),
  ]);
  return c.json({ categories: categories.map((x) => ({ id: x.id, name: x.name, slug: x.slug, count: x._count.posts })), tags: tags.map((x) => ({ id: x.id, name: x.name, slug: x.slug, count: x._count.posts })) });
});
admin.post("/categories", async (c) => {
  const v = need(c, "taxonomy.manage");
  const { name } = await body(c, z.object({ name: z.string().trim().min(2).max(50) }));
  const slug = await uniqueSlug(name, async (s) => !!(await db.category.findUnique({ where: { slug: s } })));
  const max = await db.category.aggregate({ _max: { sortOrder: true } });
  await db.category.create({ data: { name, slug, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  await audit(v.id, "taxonomy.change", { type: "category", id: slug }, { op: "create" });
  return ok(c);
});
admin.put("/categories/:id", async (c) => {
  const v = need(c, "taxonomy.manage");
  const { name } = await body(c, z.object({ name: z.string().trim().min(2).max(50) }));
  const x = await db.category.update({ where: { id: c.req.param("id") }, data: { name } }).catch(() => null);
  if (!x) throw new HttpError(404, "Category not found.");
  await audit(v.id, "taxonomy.change", { type: "category", id: x.slug }, { op: "rename", name });
  return ok(c);
});
admin.delete("/categories/:id", async (c) => {
  const v = need(c, "taxonomy.manage");
  const x = await db.category.delete({ where: { id: c.req.param("id") } }).catch(() => null);
  if (!x) throw new HttpError(404, "Category not found.");
  await audit(v.id, "taxonomy.change", { type: "category", id: x.slug }, { op: "delete" });
  return ok(c);
});
admin.delete("/tags/:id", async (c) => {
  const v = need(c, "taxonomy.manage");
  const x = await db.tag.delete({ where: { id: c.req.param("id") } }).catch(() => null);
  if (!x) throw new HttpError(404, "Tag not found.");
  await audit(v.id, "taxonomy.change", { type: "tag", id: x.slug }, { op: "delete" });
  return ok(c);
});

// ───────────── Website management ─────────────
const settingSchemas = {
  about: z.object({ mission: z.string().max(1500), vision: z.string().max(1500), philosophy: z.string().max(1500), purpose: z.string().max(1500), activities: z.array(z.string().max(200)).max(12) }),
  hero: z.object({ intro: z.string().max(400), tags: z.array(z.string().max(24)).max(8) }),
  contact: z.object({ email: z.string().max(200), location: z.string().max(200), github: z.string().max(200), x: z.string().max(200) }),
  join: z.object({ benefits: z.array(z.string().max(200)).max(10), requirements: z.array(z.string().max(300)).max(12), process: z.array(z.string().max(200)).max(10) }),
} as const;

admin.put("/site/:key", async (c) => {
  const v = need(c, "site.manage");
  const key = c.req.param("key") as keyof typeof settingSchemas;
  const schema = settingSchemas[key];
  if (!schema || !(key in SETTING_DEFAULTS)) throw new HttpError(404, "Unknown setting.");
  const d = await body(c, schema);
  await db.siteSetting.upsert({ where: { key }, update: { value: JSON.stringify(d) }, create: { key, value: JSON.stringify(d) } });
  await audit(v.id, "site.update", { type: "setting", id: key });
  return ok(c);
});

const announcementSchema = z.object({ title: z.string().trim().min(3).max(140), body: z.string().trim().min(5).max(4000), pinned: z.boolean().default(false), published: z.boolean().default(true), sendEmail: z.boolean().default(false) });
admin.get("/announcements", async (c) => {
  need(c, "site.manage");
  return c.json({ items: await db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) });
});
admin.post("/announcements", async (c) => {
  const v = need(c, "site.manage");
  const { sendEmail, ...d } = await body(c, announcementSchema);
  const a = await db.announcement.create({ data: { ...d, authorId: v.id, emailed: sendEmail && d.published } });
  await audit(v.id, "announcement.create", { type: "announcement", id: a.id }, { title: a.title, emailed: a.emailed });
  if (sendEmail && d.published) void blastAnnouncement(a.id, a.title, a.body);
  return ok(c, { id: a.id });
});
admin.put("/announcements/:id", async (c) => {
  const v = need(c, "site.manage");
  const { sendEmail: _s, ...d } = await body(c, announcementSchema);
  void _s;
  const a = await db.announcement.update({ where: { id: c.req.param("id") }, data: d }).catch(() => null);
  if (!a) throw new HttpError(404, "Announcement not found.");
  await audit(v.id, "announcement.update", { type: "announcement", id: a.id });
  return ok(c);
});
admin.delete("/announcements/:id", async (c) => {
  const v = need(c, "site.manage");
  const a = await db.announcement.delete({ where: { id: c.req.param("id") } }).catch(() => null);
  if (!a) throw new HttpError(404, "Announcement not found.");
  await audit(v.id, "announcement.delete", { type: "announcement", id: a.id });
  return ok(c);
});

async function blastAnnouncement(id: string, title: string, bodyText: string) {
  const users = await db.user.findMany({ where: { accountStatus: "active", emailVerifiedAt: { not: null } }, select: { id: true } });
  for (const u of users) await notifyUser(u.id, "announcements", "announcement", (x) => ({ name: x.name, title, body: bodyText }), `ann:${id}:${u.id}`);
}

const leadershipSchema = z.object({
  group: z.enum(["leadership", "division_lead", "member"]),
  name: z.string().trim().min(2).max(80),
  title: z.string().trim().min(2).max(80),
  bio: z.string().trim().max(400).nullable().optional(),
  photoUrl: z.string().trim().max(300).nullable().optional(),
  githubUrl: z.string().trim().max(200).nullable().optional(),
  xUrl: z.string().trim().max(200).nullable().optional(),
  linkedinUrl: z.string().trim().max(200).nullable().optional(),
  profileSlug: z.string().trim().max(80).nullable().optional(),
  divisionId: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
  visible: z.boolean().default(true),
});
admin.get("/leadership", async (c) => {
  need(c, "site.manage");
  return c.json({ items: await db.leadershipEntry.findMany({ orderBy: [{ group: "asc" }, { sortOrder: "asc" }] }) });
});
admin.post("/leadership", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, leadershipSchema);
  const e = await db.leadershipEntry.create({ data: d });
  await audit(v.id, "leadership.change", { type: "leadership", id: e.id }, { op: "create", name: e.name });
  return ok(c, { id: e.id });
});
admin.put("/leadership/:id", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, leadershipSchema);
  const e = await db.leadershipEntry.update({ where: { id: c.req.param("id") }, data: d }).catch(() => null);
  if (!e) throw new HttpError(404, "Entry not found.");
  await audit(v.id, "leadership.change", { type: "leadership", id: e.id }, { op: "update", name: e.name });
  return ok(c);
});
admin.delete("/leadership/:id", async (c) => {
  const v = need(c, "site.manage");
  const e = await db.leadershipEntry.delete({ where: { id: c.req.param("id") } }).catch(() => null);
  if (!e) throw new HttpError(404, "Entry not found.");
  await audit(v.id, "leadership.change", { type: "leadership", id: e.id }, { op: "delete", name: e.name });
  return ok(c);
});

admin.get("/media", async (c) => {
  need(c, "site.manage");
  return c.json({ items: await db.mediaAsset.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) });
});
admin.delete("/media/:id", async (c) => {
  const v = need(c, "site.manage");
  const m = await db.mediaAsset.findUnique({ where: { id: c.req.param("id") } });
  if (!m) throw new HttpError(404, "Asset not found.");
  await db.mediaAsset.delete({ where: { id: m.id } });
  await fs.rm(path.join(UPLOAD_DIR, path.basename(m.filename)), { force: true });
  await audit(v.id, "media.upload", { type: "media", id: m.filename }, { op: "delete" });
  return ok(c);
});

// ───────────── Audit log & email health ─────────────
admin.get("/audit", async (c) => {
  need(c, "audit.view");
  const q = c.req.query();
  const page = Math.max(1, Number(q.page) || 1);
  const where: Prisma.AuditLogWhereInput = q.action ? { action: { startsWith: q.action } } : {};
  const [rows, total] = await Promise.all([db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 }), db.auditLog.count({ where })]);
  const actors = new Map((await db.profile.findMany({ where: { userId: { in: rows.map((r) => r.actorId).filter(Boolean) as string[] } }, select: { userId: true, displayName: true } })).map((p) => [p.userId, p.displayName]));
  return c.json({ total, page, pages: Math.max(1, Math.ceil(total / 50)), items: rows.map((r) => ({ id: r.id, action: r.action, actor: r.actorId ? actors.get(r.actorId) ?? r.actorId : "system", targetType: r.targetType, targetId: r.targetId, meta: JSON.parse(r.meta || "{}"), createdAt: r.createdAt })) });
});

admin.get("/emails", async (c) => {
  need(c, "settings.manage");
  const rows = await db.emailOutbox.findMany({ where: { status: { in: ["failed", "queued"] } }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, toEmail: true, template: true, status: true, attempts: true, lastError: true, createdAt: true } });
  return c.json({ items: rows });
});

void slugify;
