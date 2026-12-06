import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import fs from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { userSearchWhere } from "@/server/user-search";
import { HttpError, grantRole, revokeRole, type Viewer } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { DAILY_LIMIT, notifyUser, processOutbox, sendTemplate, sendToMany, sentLastDay } from "@/lib/email";
import { csvCell, parseJson, parseList, slugify, toList, uniqueSlug } from "@/lib/utils";
import { ACADEMIC_YEARS, BRANCHES, CHOICE_TYPES, DEFAULT_EMAIL_PREFS, QUESTION_TYPES, type EmailPrefs, type QuestionType } from "@/lib/constants";
import { body, need, ok, router } from "../core";
import { decideApplication, appAnswers } from "../membership";
import { UPLOAD_DIR, mediaInUse } from "../media";
import { SETTING_DEFAULTS } from "../site";
import { twoFactorOff } from "../two-factor";
import { profileSchema, updateProfile } from "../profile-update";
import { ADMIN_ROLE_KEYS, CUSTOM_ROLE_PREFIX, DIVISION_LEAD_ROLE_KEYS, MANAGEABLE_ROLE_KEYS, PERMISSIONS, STAFF_PERMISSIONS, type Permission } from "@/lib/permissions";

export const admin = router();

// ───────────── Overview ─────────────
admin.get("/stats", async (c) => {
  need(c, "user.manage");
  const [users, members, pending, posts, reports, teams, emailsFailed] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { membershipStatus: "approved" } }),
    db.membershipApplication.count({ where: { status: "pending" } }),
    db.post.count({ where: { status: "published" } }),
    db.report.count({ where: { status: "open" } }),
    db.team.count({ where: { status: { not: "archived" } } }),
    db.emailOutbox.count({ where: { status: "failed" } }),
  ]);
  return c.json({ users, members, pending, posts, reports, teams, emailsFailed });
});

// ───────────── Users, roles, divisions ─────────────
admin.get("/users", async (c) => {
  need(c, "user.manage");
  const q = c.req.query();
  const where = userSearchWhere(q);
  const page = Math.max(1, Number(q.page) || 1);
  const [rows, total] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25, include: { profile: true, roles: { include: { role: true, division: true } } } }),
    db.user.count({ where }),
  ]);
  return c.json({
    total,
    page,
    pages: Math.max(1, Math.ceil(total / 25)),
    items: rows.map((u) => ({ id: u.id, email: u.email, name: u.profile?.displayName, slug: u.profile?.slug, avatarUrl: u.profile?.avatarUrl ?? null, verified: !!u.emailVerifiedAt, status: u.accountStatus, membership: u.membershipStatus, createdAt: u.createdAt, roles: u.roles.map((r) => ({ key: r.role.key, division: r.division?.name ?? null })) })),
  });
});

/** Admins correct someone's public profile (username, photo, branch, year…) for them. */
admin.patch("/users/:id/profile", async (c) => {
  const v = need(c, "user.manage");
  const d = await body(c, profileSchema.pick({ username: true, displayName: true, avatarUrl: true, branch: true, academicYear: true, githubUrl: true, xUrl: true, linkedinUrl: true, bio: true, skills: true, divisionId: true }));
  const target = await db.user.findUnique({ where: { id: c.req.param("id") }, select: { id: true, profile: { select: { id: true } } } });
  if (!target?.profile) throw new HttpError(404, "User not found.");
  await outranks(v, target.id);
  const r = await updateProfile(target.id, d, { canPickDivision: true, by: v.id });
  await audit(v.id, "user.profile_edit", { type: "user", id: target.id }, { fields: Object.keys(d) });
  return ok(c, r);
});

admin.post("/users/:id/status", async (c) => {
  const v = need(c, "user.manage");
  const id = c.req.param("id");
  const d = await body(c, z.object({ action: z.enum(["suspend", "restore"]), reason: z.string().trim().max(500).optional() }));
  if (id === v.id) throw new HttpError(409, "You cannot change your own account status.");
  const target = await db.user.findUnique({ where: { id }, include: { profile: true } });
  if (!target) throw new HttpError(404, "User not found.");
  if (target.accountStatus === "deleted") throw new HttpError(409, "This account was deleted by its owner and cannot be restored.");
  await outranks(v, id);
  await db.user.update({ where: { id }, data: { accountStatus: d.action === "suspend" ? "suspended" : "active" } });
  if (d.action === "suspend") await db.session.deleteMany({ where: { userId: id } });
  await audit(v.id, d.action === "suspend" ? "user.suspend" : "user.restore", { type: "user", id }, { reason: d.reason });
  // Transactional notice, sent regardless of notification preferences (it concerns the account itself)
  sendTemplate(target.email, "moderationAction", { name: target.profile?.displayName ?? "there", subject: d.action === "suspend" ? "Your CORTEX account has been restricted" : "Your CORTEX account has been restored", message: d.action === "suspend" ? `Your account was restricted by an administrator.${d.reason ? ` Reason: ${d.reason}` : ""}` : "Your account access has been restored." }, `acct:${id}:${d.action}:${Date.now()}`);
  return ok(c);
});

// For someone whose verification email never arrived. The admin vouches that the person owns this inbox: once
// verified, signing in with Google/GitHub no longer drops the password, so never do this for an account you can't place.
// Top administrators only, like 2FA reset: it switches off the anti-squatting reset in auth.ts.
admin.post("/users/:id/verify-email", async (c) => {
  const v = need(c, "role.assign");
  const id = c.req.param("id");
  if (id === v.id) throw new HttpError(409, "Verify your own email from the link we send you.");
  const target = await db.user.findUnique({ where: { id } });
  if (!target) throw new HttpError(404, "User not found.");
  if (target.accountStatus === "deleted") throw new HttpError(409, "This account was deleted by its owner.");
  if (target.emailVerifiedAt) throw new HttpError(409, "This email is already verified.");
  await outranks(v, id);
  await db.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  await audit(v.id, "user.verify_email", { type: "user", id }, { email: target.email });
  return ok(c);
});

// For someone who lost both their phone and recovery codes. Their password is still needed to sign in, and
// their sessions end so the next sign-in goes through the password again. Top administrators only.
admin.post("/users/:id/2fa/reset", async (c) => {
  const v = need(c, "role.assign");
  const id = c.req.param("id");
  if (id === v.id) throw new HttpError(409, "Turn off your own two-factor login from Settings.");
  const target = await db.user.findUnique({ where: { id }, include: { profile: true } });
  if (!target) throw new HttpError(404, "User not found.");
  if (!target.totpEnabledAt) throw new HttpError(409, "This account does not use two-factor login.");
  await outranks(v, id);
  await db.$transaction([
    db.user.update({ where: { id }, data: twoFactorOff }),
    db.session.deleteMany({ where: { userId: id } }),
  ]);
  await audit(v.id, "user.2fa_reset", { type: "user", id });
  sendTemplate(target.email, "moderationAction", { name: target.profile?.displayName ?? "there", subject: "Two-factor login was turned off on your CORTEX account", message: "An administrator turned off two-factor login on your account at your request. Sign in with your password and turn it back on from Settings. If you did not ask for this, reset your password now and contact the society." }, `acct:${id}:2fa-reset:${Date.now()}`);
  return ok(c);
});

admin.post("/users/:id/roles", async (c) => {
  const v = need(c, "role.assign");
  const id = c.req.param("id");
  const d = await body(c, z.object({ action: z.enum(["grant", "revoke"]), role: z.string().min(1), divisionId: z.string().nullable().optional() }));
  const target = await db.user.findUnique({ where: { id } });
  if (!target) throw new HttpError(404, "User not found.");
  const roleRow = await db.role.findUnique({ where: { key: d.role }, include: { permissions: { include: { permission: true } } } });
  // Titles (built-in or custom), the built-in access levels below, and access levels admins created. Learner and
  // Community member come from sign-up and membership decisions, never from here.
  const title = roleRow?.kind === "title";
  const editable = !!roleRow && !roleRow.isSystem;
  if (!roleRow || !(title || editable || (MANAGEABLE_ROLE_KEYS as readonly string[]).includes(d.role))) throw new HttpError(422, "That role cannot be assigned here.");
  // Every role, built-in or editable: a holder of role.assign through a narrower custom role must not be able to hand
  // out (or take away) more than they hold, e.g. grant Administrator to a second account of their own.
  const rolePerms = roleRow.permissions.map((rp) => rp.permission.key);
  holdsAll(v, rolePerms, "You can only assign or remove a role whose permissions you hold yourself.");
  if (d.action === "revoke" && id !== v.id) await outranks(v, id); // no demoting the officers above you
  // Any role carrying admin permissions, built-in access levels included, goes to another account: a self-granted copy
  // would outlive the officer role an admin later revokes.
  if (d.action === "grant" && id === v.id && rolePerms.some((p) => (STAFF_PERMISSIONS as string[]).includes(p))) throw new HttpError(409, "A role with admin permissions must be assigned to another account.");
  if (d.action === "grant" && (editable || title)) {
    if (target.accountStatus !== "active") throw new HttpError(409, "Only active accounts can receive this role.");
    if (id === v.id && title) throw new HttpError(409, "A title is public: ask another admin to give it to you.");
  }
  const isDivisionLead = (DIVISION_LEAD_ROLE_KEYS as readonly string[]).includes(d.role);
  const isPrivileged = (ADMIN_ROLE_KEYS as readonly string[]).includes(d.role);
  if (d.action === "grant" && isPrivileged && id === v.id) throw new HttpError(409, "Administrator access must be given to another account.");
  if (isPrivileged || isDivisionLead || d.role === "event_registrations") {
    if (target.accountStatus !== "active") throw new HttpError(409, "Only active accounts can receive an officer role.");
  }
  if (isDivisionLead) {
    if (!d.divisionId || !(await db.division.findUnique({ where: { id: d.divisionId } }))) throw new HttpError(422, "Choose a division for the lead role.");
    if (d.action === "grant" && target.membershipStatus !== "approved") throw new HttpError(409, "Only approved CORTEX members can become division leads.");
  }
  if (d.action === "revoke" && isPrivileged) {
    if (id === v.id) throw new HttpError(409, "You cannot remove your own Administrator access.");
    const remaining = await db.userRole.count({ where: { userId: { not: id }, role: { key: { in: [...ADMIN_ROLE_KEYS] } }, user: { accountStatus: "active", emailVerifiedAt: { not: null } } } });
    if (remaining === 0) throw new HttpError(409, "Keep at least one verified, active Administrator.");
  }
  if (d.action === "grant") await grantRole(id, d.role, { divisionId: isDivisionLead ? d.divisionId : null, by: v.id });
  else await revokeRole(id, d.role, isDivisionLead ? d.divisionId : undefined);
  await audit(v.id, d.action === "grant" ? "role.grant" : "role.revoke", { type: "user", id }, { role: d.role, divisionId: d.divisionId ?? null });
  return ok(c);
});

admin.post("/users/:id/membership/add", async (c) => {
  const v = need(c, "membership.review");
  const id = c.req.param("id");
  const d = await body(c, z.object({ note: z.string().trim().max(300).optional() }));
  const target = await db.user.findUnique({ where: { id }, include: { profile: true } });
  if (!target) throw new HttpError(404, "User not found.");
  if (!target.emailVerifiedAt || target.accountStatus !== "active") throw new HttpError(409, "Only verified, active accounts can be added as associates.");
  if (target.membershipStatus !== "none") throw new HttpError(409, "Only accounts without a pending or approved membership can be added directly.");
  await db.user.update({ where: { id }, data: { membershipStatus: "approved" } });
  await grantRole(id, "member", { by: v.id });
  await grantRole(id, "associate", { by: v.id });
  await audit(v.id, "membership.manual_add", { type: "user", id }, { note: d.note ?? null });
  sendTemplate(target.email, "applicationDecision", { name: target.profile?.displayName ?? target.email, approved: true, note: d.note ?? "Your membership was added by a CORTEX administrator." }, `manual-member:${id}`);
  return ok(c);
});

admin.post("/users/:id/membership/revoke", async (c) => {
  const v = need(c, "membership.review");
  const id = c.req.param("id");
  const { reason } = await body(c, z.object({ reason: z.string().trim().max(500).optional() }));
  const u = await db.user.findUnique({ where: { id } });
  if (!u || u.membershipStatus !== "approved") throw new HttpError(404, "That user is not an approved member.");
  await outranks(v, id); // this also removes division lead roles
  await db.user.update({ where: { id }, data: { membershipStatus: "none" } });
  await revokeRole(id, "member");
  await revokeRole(id, "associate");
  await revokeRole(id, "division_lead");
  await revokeRole(id, "cortex_team_lead");
  await db.chapterMember.updateMany({ where: { userId: id, status: "active" }, data: { status: "left", leftAt: new Date() } });
  await audit(v.id, "membership.revoke", { type: "user", id }, { reason });
  return ok(c);
});

// ───────────── Editable roles (Junior officers and roles admins create) ─────────────
// Built-in roles stay defined in src/lib/permissions.ts. Editable roles never count as administrative officers for
// the "keep one admin" rule, and nobody can create, change, assign or delete one beyond their own permissions.

/** Throws unless the viewer holds every permission listed: no one hands out (or takes away) more than they have. */
function holdsAll(v: Viewer, perms: Iterable<string>, message: string) {
  for (const p of perms) if (!v.perms.has(p)) throw new HttpError(403, message, { permissions: `Includes "${p}", which you do not have.` });
}

/** Acting on someone else's account (suspend, edit, reset 2FA, remove membership) needs every permission that account
 *  holds, so a narrower custom role cannot lock out, rename or demote the officers above it. */
async function outranks(v: Viewer, userId: string) {
  const rows = await db.rolePermission.findMany({ where: { role: { users: { some: { userId } } } }, select: { permission: { select: { key: true } } } });
  holdsAll(v, rows.map((r) => r.permission.key), "You can only manage accounts whose permissions you hold yourself.");
}

const roleSchema = z.object({
  kind: z.enum(["access", "title"]).default("access"),
  name: z.string().trim().min(2, "Give the role a name.").max(60),
  description: z.string().trim().max(200).nullable().optional(),
  permissions: z.array(z.enum(Object.keys(PERMISSIONS) as [Permission, ...Permission[]])).max(100).default([]),
});

async function permissionIds(keys: string[]) {
  const rows = await db.permission.findMany({ where: { key: { in: keys } }, select: { id: true } });
  if (rows.length !== new Set(keys).size) throw new HttpError(409, "Some permissions are missing from the database. Run the roles sync first.");
  return rows.map((r) => r.id);
}

async function nameTaken(name: string, exceptId?: string) {
  return !!(await db.role.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) } }));
}

admin.post("/roles", async (c) => {
  const v = need(c, "settings.manage");
  const d = await body(c, roleSchema);
  if (d.kind === "title") d.permissions = []; // a title is a name, never a permission
  holdsAll(v, d.permissions, "You can only give a role permissions you hold yourself.");
  if (await nameTaken(d.name)) throw new HttpError(409, "A role with that name already exists.", { name: "Already in use." });
  const root = CUSTOM_ROLE_PREFIX + (slugify(d.name, 40).replace(/-/g, "_") || "role");
  let key = root;
  for (let i = 2; await db.role.findUnique({ where: { key } }); i++) key = `${root}_${i}`;
  const ids = await permissionIds(d.permissions);
  await db.role.create({ data: { key, name: d.name, description: d.description || null, kind: d.kind, isSystem: false, permissions: { create: ids.map((permissionId) => ({ permissionId })) } } });
  await audit(v.id, "role.create", { type: "role", id: key }, { name: d.name, permissions: d.permissions });
  return ok(c, { key });
});

admin.put("/roles/:id", async (c) => {
  const v = need(c, "settings.manage");
  const d = await body(c, roleSchema);
  const role = await db.role.findUnique({ where: { id: c.req.param("id") }, include: { permissions: { include: { permission: true } } } });
  if (!role) throw new HttpError(404, "Role not found.");
  if (role.isSystem) throw new HttpError(409, "Built-in roles cannot be edited here.");
  if (role.kind === "title") d.permissions = [];
  const current = role.permissions.map((rp) => rp.permission.key);
  holdsAll(v, [...current, ...d.permissions], "You can only edit a role within the permissions you hold yourself.");
  if (current.some((p) => !(d.permissions as string[]).includes(p))) {
    for (const h of await db.userRole.findMany({ where: { roleId: role.id, userId: { not: v.id } }, select: { userId: true }, distinct: ["userId"] })) await outranks(v, h.userId);
  }
  // Like self-assignment: nobody adds admin permissions to a role they hold, or those powers would outlive their
  // own officer role being revoked. Another admin has to make that change.
  const addsStaff = d.permissions.some((p) => (STAFF_PERMISSIONS as string[]).includes(p) && !current.includes(p));
  if (addsStaff && (await db.userRole.count({ where: { roleId: role.id, userId: v.id } }))) throw new HttpError(409, "You hold this role: ask another admin to add admin permissions to it.", { permissions: "Another admin must add admin permissions to a role you hold." });
  if (await nameTaken(d.name, role.id)) throw new HttpError(409, "A role with that name already exists.", { name: "Already in use." });
  const ids = await permissionIds(d.permissions);
  await db.$transaction([
    db.role.update({ where: { id: role.id }, data: { name: d.name, description: d.description || null } }),
    db.rolePermission.deleteMany({ where: { roleId: role.id } }),
    db.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId: role.id, permissionId })) }),
  ]);
  await audit(v.id, "role.update", { type: "role", id: role.key }, { name: d.name, permissions: d.permissions });
  return ok(c);
});

admin.delete("/roles/:id", async (c) => {
  const v = need(c, "settings.manage");
  const role = await db.role.findUnique({ where: { id: c.req.param("id") }, include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } } });
  if (!role) throw new HttpError(404, "Role not found.");
  if (role.isSystem) throw new HttpError(409, "Built-in roles cannot be deleted.");
  holdsAll(v, role.permissions.map((rp) => rp.permission.key), "You can only delete a role within the permissions you hold yourself.");
  // Deleting a role takes it from everyone who holds it: only from people you could take it from one by one.
  for (const h of await db.userRole.findMany({ where: { roleId: role.id, userId: { not: v.id } }, select: { userId: true }, distinct: ["userId"] })) await outranks(v, h.userId);
  await db.role.delete({ where: { id: role.id } }); // its assignments go with it (cascade)
  await audit(v.id, "role.delete", { type: "role", id: role.key }, { name: role.name, holders: role._count.users });
  return ok(c);
});

// ───────────── Chapters / member batches ─────────────
admin.get("/chapters", async (c) => {
  const v = need(c, "site.manage");
  // Login emails are account data: shown only to people who may also manage users.
  const showEmail = v.perms.has("user.manage");
  const rows = await db.chapter.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: { members: { where: { status: "active" }, orderBy: { joinedAt: "asc" }, include: { user: { select: { id: true, email: true, profile: { select: { displayName: true } } } } } } },
  });
  return c.json({ items: rows.map((chapter) => ({ ...chapter, members: chapter.members.map((m) => ({ id: m.id, userId: m.user.id, name: m.user.profile?.displayName ?? (showEmail ? m.user.email : "Member"), email: showEmail ? m.user.email : "", role: m.role, joinedAt: m.joinedAt })) })) });
});

const chapterInput = z.object({ name: z.string().trim().min(2).max(80), batch: z.string().trim().min(2).max(80), description: z.string().trim().max(1000).optional() });
admin.post("/chapters", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, chapterInput);
  if (await db.chapter.findFirst({ where: { name: d.name, batch: d.batch } })) throw new HttpError(409, "A chapter with that name and batch already exists.");
  const chapter = await db.chapter.create({ data: { ...d, createdById: v.id } });
  await audit(v.id, "chapter.create", { type: "chapter", id: chapter.id }, { name: chapter.name, batch: chapter.batch });
  return c.json({ ok: true, id: chapter.id });
});

admin.put("/chapters/:id", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, chapterInput.extend({ status: z.enum(["active", "archived"]) }));
  const chapter = await db.chapter.update({ where: { id: c.req.param("id") }, data: d }).catch(() => null);
  if (!chapter) throw new HttpError(404, "Chapter not found.");
  await audit(v.id, "chapter.update", { type: "chapter", id: chapter.id }, { name: chapter.name, batch: chapter.batch, status: chapter.status });
  return ok(c);
});

admin.post("/chapters/:id/members", async (c) => {
  const v = need(c, "site.manage");
  // Adding someone to a chapter approves their membership, so it also needs the membership reviewer permission.
  need(c, "membership.review");
  const chapterId = c.req.param("id");
  const d = await body(c, z.object({ userIds: z.array(z.string().min(1)).min(1).max(100), role: z.enum(["associate", "team_lead"]) }).transform((value) => ({ ...value, userIds: [...new Set(value.userIds)] })));
  const chapter = await db.chapter.findUnique({ where: { id: chapterId } });
  if (!chapter) throw new HttpError(404, "Chapter not found.");
  if (chapter.status !== "active") throw new HttpError(409, "Archived chapters cannot accept new members.");
  const users = await db.user.findMany({ where: { id: { in: d.userIds } }, include: { profile: true } });
  if (users.length !== d.userIds.length) throw new HttpError(404, "One or more selected accounts no longer exist.");
  const ineligible = users.find((u) => !u.emailVerifiedAt || u.accountStatus !== "active" || !["none", "approved"].includes(u.membershipStatus));
  if (ineligible) throw new HttpError(409, `${ineligible.profile?.displayName ?? ineligible.email} must be verified, active, and not awaiting a membership decision.`);
  const memberRole = await db.role.findUnique({ where: { key: "member" } });
  const associateRole = await db.role.findUnique({ where: { key: "associate" } });
  if (!memberRole || !associateRole) throw new HttpError(500, "Community roles are not initialized. Run the role seeder first.");
  await db.$transaction(async (tx) => {
    for (const user of users) {
      if (user.membershipStatus === "none") await tx.user.update({ where: { id: user.id }, data: { membershipStatus: "approved" } });
      for (const role of [memberRole, associateRole]) {
        const existing = await tx.userRole.findFirst({ where: { userId: user.id, roleId: role.id, divisionId: null } });
        if (!existing) await tx.userRole.create({ data: { userId: user.id, roleId: role.id, assignedById: v.id } });
      }
      await tx.chapterMember.upsert({
        where: { chapterId_userId: { chapterId, userId: user.id } },
        create: { chapterId, userId: user.id, role: d.role },
        update: { role: d.role, status: "active", joinedAt: new Date(), leftAt: null },
      });
    }
  });
  for (const user of users) {
    await audit(v.id, "chapter.member.add", { type: "chapter_member", id: `${chapterId}:${user.id}` }, { chapterId, role: d.role });
    if (user.membershipStatus === "none") sendTemplate(user.email, "applicationDecision", { name: user.profile?.displayName ?? user.email, approved: true, note: `You were added to the ${chapter.name} community chapter (${chapter.batch}).` }, `chapter-member:${chapterId}:${user.id}`);
  }
  return c.json({ ok: true, added: users.length });
});

admin.delete("/chapters/:id/members/:userId", async (c) => {
  const v = need(c, "site.manage");
  const chapterId = c.req.param("id");
  const userId = c.req.param("userId");
  const result = await db.chapterMember.updateMany({ where: { chapterId, userId, status: "active" }, data: { status: "left", leftAt: new Date() } });
  if (!result.count) throw new HttpError(404, "Active chapter member not found.");
  await audit(v.id, "chapter.member.remove", { type: "chapter_member", id: `${chapterId}:${userId}` }, { chapterId });
  return ok(c);
});

const divisionInput = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().max(60).optional(),
  tagline: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(1500).nullable().optional(),
  sortOrder: z.number().int().default(0),
});

admin.post("/divisions", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, divisionInput);
  const slug = await uniqueSlug(d.slug || d.name, async (s) => !!(await db.division.findUnique({ where: { slug: s } })));
  const div = await db.division.create({ data: { ...d, slug } });
  await audit(v.id, "division.create", { type: "division", id: div.id }, { name: div.name, slug: div.slug });
  return ok(c, { id: div.id, slug: div.slug });
});

admin.patch("/divisions/:id", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, divisionInput);
  const current = await db.division.findUnique({ where: { id: c.req.param("id") } });
  if (!current) throw new HttpError(404, "Division not found.");
  const slug = await uniqueSlug(d.slug || d.name, async (s) => s !== current.slug && !!(await db.division.findUnique({ where: { slug: s } })));
  const div = await db.division.update({ where: { id: current.id }, data: { ...d, slug } });
  await audit(v.id, "division.update", { type: "division", id: div.id }, { name: div.name, slug: div.slug });
  return ok(c);
});

admin.delete("/divisions/:id", async (c) => {
  const v = need(c, "site.manage");
  const id = c.req.param("id");
  const current = await db.division.findUnique({ where: { id } });
  if (!current) throw new HttpError(404, "Division not found.");
  const [profiles, roles, roadmaps, positions, applications] = await Promise.all([
    db.profile.count({ where: { divisionId: id } }),
    db.userRole.count({ where: { divisionId: id } }),
    db.roadmap.count({ where: { divisionId: id } }),
    db.leadershipEntry.count({ where: { divisionId: id } }),
    db.membershipApplication.count({ where: { preferredDivisionId: id } }),
  ]);
  if (profiles + roles + roadmaps + positions + applications > 0) {
    throw new HttpError(409, "This division still has linked profiles, roles, roadmaps, positions or applications. Reassign those first.");
  }
  await db.division.delete({ where: { id } });
  await audit(v.id, "division.delete", { type: "division", id }, { name: current.name });
  return ok(c);
});

// ───────────── Membership applications ─────────────
admin.get("/applications", async (c) => {
  need(c, "membership.review");
  const rows = await db.membershipApplication.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: { user: { select: { email: true, profile: { select: { slug: true } } } } },
    take: 200,
  });
  const divisions = new Map((await db.division.findMany()).map((d) => [d.id, d.name]));
  return c.json({
    items: rows.map((a) => ({ id: a.id, status: a.status, fullName: a.fullName, email: a.user.email, slug: a.user.profile?.slug, branch: a.branch, academicYear: a.academicYear, collegeEmail: a.collegeEmail, interests: parseList(a.interests), skills: parseList(a.skills), preferredDivision: a.preferredDivisionId ? divisions.get(a.preferredDivisionId) ?? null : null, githubUrl: a.githubUrl, xUrl: a.xUrl, experience: a.experience, motivation: a.motivation, answers: appAnswers(a.answers), reviewNote: a.reviewNote, createdAt: a.createdAt, decidedAt: a.decidedAt })),
  });
});

admin.get("/applications.csv", async (c) => {
  need(c, "membership.review");
  const raw = c.req.query("status");
  const status = ["pending", "approved", "rejected"].includes(raw ?? "") ? raw : undefined; // only a checked value reaches the query and file name
  const [rows, divisions, questions] = await Promise.all([
    db.membershipApplication.findMany({ where: { status }, orderBy: { createdAt: "asc" }, include: { user: { select: { email: true } } } }),
    db.division.findMany({ select: { id: true, name: true } }),
    db.applicationField.findMany({ where: { form: "join" }, orderBy: [{ sortOrder: "asc" }, { key: "asc" }] }),
  ]);
  const div = new Map(divisions.map((d) => [d.id, d.name]));
  const head = ["Name", "Account email", "College email", "Branch", "Year", "Status", "Preferred division", "Interests", "Skills", "GitHub", "X", "Projects", "Why join", "Applied (UTC)", "Decided (UTC)", "Review note", ...questions.map((q) => q.label)];
  const csv = [head, ...rows.map((a) => {
    const answers = appAnswers(a.answers);
    return [a.fullName, a.user.email, a.collegeEmail ?? "", a.branch, a.academicYear, a.status, a.preferredDivisionId ? div.get(a.preferredDivisionId) ?? "" : "", parseList(a.interests).join(", "), parseList(a.skills).join(", "), a.githubUrl ?? "", a.xUrl ?? "", a.experience ?? "", a.motivation, a.createdAt.toISOString(), a.decidedAt?.toISOString() ?? "", a.reviewNote ?? "",
      ...questions.map((q) => { const x = answers[q.key]; return Array.isArray(x) ? x.join(", ") : x == null ? "" : String(x); })];
  })].map((r) => r.map(csvCell).join(",")).join("\r\n");
  c.header("Content-Type", "text/csv; charset=utf-8");
  c.header("Content-Disposition", `attachment; filename="applications${status ? `-${status}` : ""}.csv"`);
  return c.body(`\uFEFF${csv}`); // the BOM makes Excel read names in other scripts correctly
});

admin.post("/applications/:id/decision", async (c) => {
  const v = need(c, "membership.review");
  const d = await body(c, z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(500).optional() }));
  await decideApplication(v.id, c.req.param("id"), d.decision, d.note);
  return ok(c);
});

const fieldSchema = z.object({ key: z.string().trim().regex(/^[a-z][a-z0-9_]{1,30}$/, "Lowercase letters, numbers and underscores."), label: z.string().trim().min(2).max(120), help: z.string().trim().max(200).nullable().optional(), type: z.enum(Object.keys(QUESTION_TYPES) as [QuestionType, ...QuestionType[]]), options: z.array(z.string().trim().min(1).max(200)).max(50).default([]), min: z.number().int().min(0).max(100000).nullable().optional(), max: z.number().int().min(1).max(100000).nullable().optional(), required: z.boolean().default(false), active: z.boolean().default(true), sortOrder: z.number().int().default(0), form: z.enum(["join", "welcome"]).default("join") });
/** Rules that span fields: choice questions need options, and a minimum can't exceed the maximum. Returns the row data. */
function questionData<T extends Omit<z.infer<typeof fieldSchema>, "key">>(d: T) {
  const choice = CHOICE_TYPES.includes(d.type);
  if (choice && d.options.length === 0) throw new HttpError(422, "Add at least one option.", { options: "Dropdowns, radio buttons and checkboxes need options." });
  if (d.min != null && d.max != null && d.min > d.max) throw new HttpError(422, "The minimum is larger than the maximum.", { min: "Must be less than or equal to the maximum." });
  return { ...d, options: toList(choice ? d.options : []), min: d.min ?? null, max: d.max ?? null };
}
admin.get("/application-fields", async (c) => {
  need(c, "settings.manage");
  const rows = await db.applicationField.findMany({ orderBy: { sortOrder: "asc" } });
  return c.json({ items: rows.map((f) => ({ ...f, options: parseList(f.options) })) });
});
admin.post("/application-fields", async (c) => {
  const v = need(c, "settings.manage");
  const d = await body(c, fieldSchema);
  if (await db.applicationField.findUnique({ where: { key: d.key } })) throw new HttpError(409, "That key is already in use.", { key: "Already in use." });
  await db.applicationField.create({ data: questionData(d) });
  await audit(v.id, "application_field.change", { type: "application_field", id: d.key }, { op: "create" });
  return ok(c);
});
/** Save a new order for one form's questions: `ids` is the full list, top to bottom. */
admin.post("/application-fields/reorder", async (c) => {
  const v = need(c, "settings.manage");
  const { ids } = await body(c, z.object({ ids: z.array(z.string()).min(1).max(200) }));
  const rows = await db.applicationField.findMany({ where: { id: { in: ids } }, select: { form: true } });
  if (rows.length !== ids.length || new Set(ids).size !== ids.length || new Set(rows.map((r) => r.form)).size !== 1) throw new HttpError(422, "The question list changed. Reload the page and try again.");
  await db.$transaction(ids.map((id, i) => db.applicationField.update({ where: { id }, data: { sortOrder: i + 1 } })));
  await audit(v.id, "application_field.change", { type: "application_field", id: rows[0].form }, { op: "reorder" });
  return ok(c);
});
/** Duplicate a question. The copy starts hidden at the end, so a live form never changes before it is edited. */
admin.post("/application-fields/:id/copy", async (c) => {
  const v = need(c, "settings.manage");
  const f = await db.applicationField.findUnique({ where: { id: c.req.param("id") } });
  if (!f) throw new HttpError(404, "Field not found.");
  const taken = new Set((await db.applicationField.findMany({ select: { key: true } })).map((r) => r.key));
  const base = `${f.key.slice(0, 24)}_copy`;
  const key = [base, ...Array.from({ length: 98 }, (_, i) => `${base}${i + 2}`)].find((k) => !taken.has(k));
  if (!key) throw new HttpError(409, "Too many copies of this question already.");
  const last = await db.applicationField.aggregate({ where: { form: f.form }, _max: { sortOrder: true } });
  const { id: _id, ...rest } = f;
  void _id;
  await db.applicationField.create({ data: { ...rest, key, label: `${f.label} (copy)`.slice(0, 120), active: false, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
  await audit(v.id, "application_field.change", { type: "application_field", id: key }, { op: "copy", from: f.key });
  return ok(c);
});
admin.put("/application-fields/:id", async (c) => {
  const v = need(c, "settings.manage");
  const d = await body(c, fieldSchema.omit({ key: true }));
  const f = await db.applicationField.update({ where: { id: c.req.param("id") }, data: questionData(d) }).catch(() => null);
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
  const rows = await db.post.findMany({ orderBy: { updatedAt: "desc" }, take: 200, include: { author: { select: { profile: { select: { displayName: true } } } }, _count: { select: { comments: true } } } });
  return c.json({ items: rows.map((p) => ({ id: p.id, slug: p.slug, title: p.title, status: p.status, featured: p.featured, author: p.author.profile?.displayName ?? "Member", comments: p._count.comments, updatedAt: p.updatedAt, removedReason: p.removedReason })) });
});

admin.post("/posts/:id/moderate", async (c) => {
  const v = need(c, "blog.moderate");
  const d = await body(c, z.object({ action: z.enum(["remove", "restore", "feature", "unfeature"]), reason: z.string().trim().max(500).optional() }));
  const post = await db.post.findUnique({ where: { id: c.req.param("id") } });
  if (!post) throw new HttpError(404, "Article not found.");
  if (d.action === "restore" && post.status !== "removed") throw new HttpError(409, "Only removed articles can be restored.");
  if (d.action === "remove") {
    if (post.status !== "published") throw new HttpError(409, "Only published articles can be removed.");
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
  // "Removed" also means the author deleted it themselves, so only a hidden comment can come back.
  if (d.action === "restore" && cm.status !== "hidden") throw new HttpError(409, "Only hidden comments can be restored.");
  if (d.action === "hide" && cm.status !== "visible") throw new HttpError(409, "Only visible comments can be hidden.");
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
      await db.comment.updateMany({ where: { id: r.targetId, status: d.action === "hide" ? "visible" : { in: ["visible", "hidden"] } }, data: { status: d.action === "hide" ? "hidden" : "removed" } });
    } else {
      if (!v.perms.has("blog.moderate")) throw new HttpError(403, "You do not have permission to remove articles.");
      await db.post.updateMany({ where: { id: r.targetId, status: "published" }, data: { status: "removed", removedReason: d.note || "Removed after a report", featured: false } });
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
// Admin-entered links render as <a href>/<img src>: accept only https:// (or an uploaded /media/ image), never
// javascript:/data: URLs. Empty input stays allowed.
const isHttps = (s: string) => { try { return new URL(s).protocol === "https:"; } catch { return false; } };
const linkOrEmpty = (max: number) => z.string().trim().max(max).refine((s) => s === "" || isHttps(s), "Use a full https:// link.");
const optLink = (max: number) => z.string().trim().max(max).transform((s) => s || null).nullable().optional()
  .refine((s) => s == null || isHttps(s), "Use a full https:// link.");
const optImage = z.string().trim().max(300).transform((s) => s || null).nullable().optional()
  .refine((s) => s == null || /^\/media\/[\w-]+\.(png|jpg|webp|gif)$/.test(s) || isHttps(s), "Use an uploaded image or an https:// link.");

const settingSchemas = {
  about: z.object({ heading: z.string().trim().min(2).max(100), mission: z.string().max(1500), vision: z.string().max(1500), philosophy: z.string().max(1500), purpose: z.string().max(1500), activities: z.array(z.string().max(200)).max(12) }),
  hero: z.object({ kicker: z.string().trim().min(2).max(80), title: z.string().trim().min(2).max(80), highlight: z.string().trim().min(2).max(80), intro: z.string().max(400), ctaLabel: z.string().trim().min(2).max(60), tags: z.array(z.string().max(24)).max(8), membersExtra: z.number().int().min(-10000).max(100000).default(0) }),
  contact: z.object({ email: z.string().max(200), location: z.string().max(200), instagram: linkOrEmpty(200), linkedin: linkOrEmpty(200), github: linkOrEmpty(200), x: linkOrEmpty(200) }),
  divisionSection: z.object({ title: z.string().trim().min(2).max(100), blurb: z.string().trim().max(400) }),
  memories: z.object({ show: z.boolean().default(true) }),
  join: z.object({ heading: z.string().trim().min(2).max(100), intro: z.string().trim().max(1000), applicationsOpen: z.boolean().default(false), closesAt: z.string().datetime({ offset: true }).nullable().optional(), benefits: z.array(z.string().max(200)).max(10), requirements: z.array(z.string().max(300)).max(12), process: z.array(z.string().max(200)).max(10) }),
} as const;

admin.put("/site/:key", async (c) => {
  const v = need(c, "site.manage");
  const key = c.req.param("key") as keyof typeof settingSchemas;
  const schema = Object.hasOwn(settingSchemas, key) ? settingSchemas[key] : undefined; // not "constructor", "__proto__"…
  if (!schema || !Object.hasOwn(SETTING_DEFAULTS, key)) throw new HttpError(404, "Unknown setting.");
  // Keep stored fields this form doesn't send (the Website page's Join form has no closing date).
  const d = { ...parseJson<object>((await db.siteSetting.findUnique({ where: { key } }))?.value, {}), ...(await body(c, schema)) };
  await db.siteSetting.upsert({ where: { key }, update: { value: JSON.stringify(d) }, create: { key, value: JSON.stringify(d) } });
  await audit(v.id, "site.update", { type: "setting", id: key });
  return ok(c);
});

const announcementSchema = z.object({ title: z.string().trim().min(3).max(140), body: z.string().trim().min(5).max(4000), pinned: z.boolean().default(false), published: z.boolean().default(true), sendEmail: z.boolean().default(false),
  // Hours from now to keep it on the site; 0 = until removed; "keep" (editing) leaves the end time as it is.
  showFor: z.enum(["keep", "0", "24", "72", "168", "336", "720"]).nullish() });
const endsAt = (showFor: string | null | undefined) => (showFor === "keep" || showFor == null ? undefined : showFor === "0" ? null : new Date(Date.now() + Number(showFor) * 3_600_000));
admin.get("/announcements", async (c) => {
  need(c, "site.manage");
  return c.json({ items: await db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) });
});
admin.post("/announcements", async (c) => {
  const v = need(c, "site.manage");
  const { sendEmail, showFor, ...d } = await body(c, announcementSchema);
  const a = await db.announcement.create({ data: { ...d, endsAt: endsAt(showFor), authorId: v.id, emailed: sendEmail && d.published } });
  await audit(v.id, "announcement.create", { type: "announcement", id: a.id }, { title: a.title, emailed: a.emailed });
  if (sendEmail && d.published) void blastAnnouncement(a.id, a.title, a.body);
  return ok(c, { id: a.id });
});
admin.put("/announcements/:id", async (c) => {
  const v = need(c, "site.manage");
  const { sendEmail: _s, showFor, ...d } = await body(c, announcementSchema);
  void _s;
  const a = await db.announcement.update({ where: { id: c.req.param("id") }, data: { ...d, endsAt: endsAt(showFor) } }).catch(() => null);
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

// ───────────── Email ─────────────
/** Email goes only to the Administrator access level, not to custom roles that happen to hold settings.manage. */
function needAdministrator(c: Parameters<typeof need>[0]) {
  const v = need(c, "settings.manage");
  if (!v.roles.includes("admin")) throw new HttpError(403, "Only Administrators can send email.");
  return v;
}
const optId = z.string().trim().max(40).nullable().optional();
const recipientSchema = z.object({
  audience: z.enum(["one", "members", "pending", "everyone", "event", "team", "division", "chapter"]),
  to: z.union([z.string().trim().max(254), z.array(z.string().trim().max(254)).max(50)]).default(""), // one email or a list
  branch: z.enum(BRANCHES).nullable().optional(), // narrows a group of accounts
  year: z.enum(ACADEMIC_YEARS).nullable().optional(),
  eventId: optId,
  teamId: optId,
  divisionId: optId,
  chapterId: optId,
});
const mailSchema = recipientSchema.extend({
  subject: z.string().trim().min(3).max(140),
  body: z.string().trim().min(5).max(8000),
  confirm: z.boolean().default(false),
  test: z.boolean().default(false), // only to the sender, to check how it looks
});
const MAIL_GROUP = { members: { membershipStatus: "approved" }, pending: { membershipStatus: "pending" }, everyone: {}, team: {}, division: {}, chapter: {} } as const;
const mailPick = { id: true, email: true, emailPrefs: true, profile: { select: { displayName: true } } } as const;
const mailName = (u: { id: string; email: string; profile: { displayName: string } | null }) => ({ id: u.id, email: u.email, name: u.profile?.displayName ?? "there" });
const need1 = (id: string | null | undefined, field: string, what: string) => { if (!id) throw new HttpError(422, `Pick ${what}.`, { [field]: `Pick ${what}.` }); return id; };

/** Who an admin email goes to. The live count on /admin/emails and the send use the same list. */
async function mailRecipients(d: z.infer<typeof recipientSchema>): Promise<{ id: string; email: string; name: string }[]> {
  if (d.audience === "one") {
    // A direct message: goes even to an unverified account or one that turned announcements off.
    const emails = [...new Set((Array.isArray(d.to) ? d.to : [d.to]).map((e) => e.trim().toLowerCase()).filter(Boolean))];
    const users = emails.length ? await db.user.findMany({ where: { email: { in: emails, mode: "insensitive" }, accountStatus: "active" }, select: mailPick }) : [];
    const found = new Set(users.map((u) => u.email.toLowerCase()));
    const missing = emails.filter((e) => !found.has(e));
    if (!emails.length || missing.length) {
      const msg = !emails.length ? "Add at least one person." : `No active account uses ${missing.join(", ")}.`;
      throw new HttpError(422, msg, { to: msg });
    }
    return users.map(mailName);
  }
  if (d.audience === "event") {
    // Everyone with a confirmed seat, guests without an account too: it's about their registration, so always sent.
    const eventId = need1(d.eventId, "eventId", "an event");
    return (await db.eventRegistration.findMany({ where: { eventId, status: "confirmed" }, select: { id: true, email: true, name: true } }));
  }
  const where: Prisma.UserWhereInput = { accountStatus: "active", emailVerifiedAt: { not: null }, ...MAIL_GROUP[d.audience] };
  if (d.audience === "team") where.teamMemberships = { some: { teamId: need1(d.teamId, "teamId", "a team") } };
  if (d.audience === "chapter") where.chapterMemberships = { some: { chapterId: need1(d.chapterId, "chapterId", "a chapter"), status: "active" } };
  const profile: Prisma.ProfileWhereInput = {
    ...(d.audience === "division" ? { divisionId: need1(d.divisionId, "divisionId", "a division") } : {}),
    ...(d.branch ? { branch: d.branch } : {}),
    ...(d.year ? { academicYear: d.year } : {}),
  };
  if (Object.keys(profile).length) where.profile = profile;
  const users = await db.user.findMany({ where, select: mailPick });
  // Applicants hear about their own application (auditions) whatever their announcement setting.
  return (d.audience === "pending" ? users : users.filter((u) => ({ ...DEFAULT_EMAIL_PREFS, ...parseJson<Partial<EmailPrefs>>(u.emailPrefs, {}) }).announcements)).map(mailName);
}
admin.post("/emails/count", async (c) => {
  needAdministrator(c);
  return ok(c, { count: (await mailRecipients(await body(c, recipientSchema))).length });
});
admin.post("/emails/send", async (c) => {
  const v = needAdministrator(c);
  const d = await body(c, mailSchema);
  let people;
  if (d.test) {
    const me = await db.user.findUniqueOrThrow({ where: { id: v.id }, select: mailPick });
    people = [mailName(me)];
  } else {
    if (d.audience !== "one" && !d.confirm) throw new HttpError(422, "Tick the box to confirm sending to the whole group.", { confirm: "Needed to email a group." });
    people = await mailRecipients(d);
  }
  if (!people.length) throw new HttpError(422, "Nobody in that group can receive email right now.");
  const left = Math.max(0, DAILY_LIMIT - (await sentLastDay()));
  if (people.length > left) throw new HttpError(422, `That is ${people.length} emails, but only ${left} of the ${DAILY_LIMIT} a day are left. Try again later.`);
  const batch = crypto.randomUUID();
  const subject = d.test ? `[Test] ${d.subject}` : d.subject;
  const count = await sendToMany("message", people.map((u) => ({ to: u.email, data: { name: u.name, subject, body: d.body }, dedupeKey: `msg:${batch}:${u.id}` })));
  await audit(v.id, "email.send", { type: "email", id: batch }, { audience: d.test ? "test" : d.audience, branch: d.branch, year: d.year, eventId: d.eventId, teamId: d.teamId, divisionId: d.divisionId, chapterId: d.chapterId, count, subject });
  return ok(c, { count });
});
admin.post("/emails/retry", async (c) => {
  needAdministrator(c);
  return ok(c, { tried: await processOutbox(50) });
});

async function blastAnnouncement(id: string, title: string, bodyText: string) {
  const users = await db.user.findMany({ where: { accountStatus: "active", emailVerifiedAt: { not: null } }, select: { id: true } });
  for (const u of users) await notifyUser(u.id, "announcements", "announcement", (x) => ({ name: x.name, title, body: bodyText }), `ann:${id}:${u.id}`);
}

/** A team's year: past teams stay on /team, and a team can be added ahead of time for a future year. */
const teamYear = z.number().int().min(2020).max(2100).default(() => new Date().getFullYear());
const leadershipSchema = z.object({
  group: z.enum(["leadership", "division_lead", "member"]),
  name: z.string().trim().max(80).optional(),
  title: z.string().trim().min(2).max(80),
  bio: z.string().trim().max(400).nullable().optional(),
  photoUrl: optImage,
  githubUrl: optLink(200),
  xUrl: optLink(200),
  linkedinUrl: optLink(200),
  profileSlug: z.string().trim().max(80).transform((s) => s.replace(/^@/, "").toLowerCase()).nullable().optional(), // a username; "@name" is accepted
  divisionId: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
  visible: z.boolean().default(true),
  year: teamYear,
});
async function prepareLeadershipEntry(d: z.infer<typeof leadershipSchema>) {
  let name = d.name?.trim() ?? "";
  if (d.profileSlug) {
    const profile = await db.profile.findFirst({
      where: { slug: d.profileSlug, isPublic: true, user: { accountStatus: "active", emailVerifiedAt: { not: null } } },
      select: { displayName: true },
    });
    if (!profile) throw new HttpError(422, "No active public profile has that username.", { profileSlug: "No active, public profile has that username. Check the spelling, or ask them to make their profile public." });
    name = profile.displayName;
  }
  if (name.length < 2) throw new HttpError(422, "Choose a profile or enter a display name.", { name: "Link a public account or enter a name." });
  return { ...d, name, profileSlug: d.profileSlug || null };
}
const positionSchema = z.object({
  group: z.enum(["leadership", "division_lead", "member"]),
  title: z.string().trim().min(2).max(80),
  divisionId: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
  visible: z.boolean().default(true),
  year: teamYear,
});
admin.get("/leadership", async (c) => {
  need(c, "site.manage");
  return c.json({ items: await db.leadershipEntry.findMany({ orderBy: [{ year: "desc" }, { group: "asc" }, { sortOrder: "asc" }] }) });
});
admin.post("/positions", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, positionSchema);
  if (d.divisionId && !(await db.division.findUnique({ where: { id: d.divisionId } }))) throw new HttpError(422, "Choose an existing division.");
  const position = await db.leadershipEntry.create({ data: { ...d, name: "Vacant", divisionId: d.divisionId || null } });
  await audit(v.id, "leadership.change", { type: "leadership", id: position.id }, { op: "position.create", title: position.title, group: position.group });
  return ok(c, { id: position.id });
});
admin.post("/leadership", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, leadershipSchema);
  const e = await db.leadershipEntry.create({ data: await prepareLeadershipEntry(d) });
  await audit(v.id, "leadership.change", { type: "leadership", id: e.id }, { op: "create", name: e.name });
  return ok(c, { id: e.id });
});
admin.put("/leadership/:id", async (c) => {
  const v = need(c, "site.manage");
  const d = await body(c, leadershipSchema);
  const e = await db.leadershipEntry.update({ where: { id: c.req.param("id") }, data: await prepareLeadershipEntry(d) }).catch(() => null);
  if (!e) throw new HttpError(404, "Entry not found.");
  await audit(v.id, "leadership.change", { type: "leadership", id: e.id }, { op: "update", name: e.name });
  return ok(c);
});
admin.post("/leadership/:id/vacate", async (c) => {
  const v = need(c, "site.manage");
  const current = await db.leadershipEntry.findUnique({ where: { id: c.req.param("id") } });
  if (!current) throw new HttpError(404, "Position not found.");
  const linked = current.profileSlug ? await db.profile.findUnique({ where: { slug: current.profileSlug }, select: { userId: true } }) : null;
  if (linked) {
    // Vacating revokes the officer and lead roles below, so it needs what revoking them in Users & roles needs.
    if (!v.perms.has("role.assign")) throw new HttpError(403, "Vacating a linked position removes its role: ask someone who can assign roles.");
    await outranks(v, linked.userId);
    const officerRole: Record<string, string> = { President: "president", "Vice President": "vice_president", "Faculty Coordinator": "faculty_coordinator", Treasurer: "treasurer", "Junior President": "junior_president", "Junior Vice President": "junior_vice_president" };
    const role = officerRole[current.title];
    if (role) await revokeRole(linked.userId, role); // the title only: their access level stays until changed in Users & roles
    if (current.group === "division_lead" && current.divisionId) {
      await revokeRole(linked.userId, "cortex_team_lead", current.divisionId);
      await revokeRole(linked.userId, "division_lead", current.divisionId);
    }
  }
  await db.leadershipEntry.update({ where: { id: current.id }, data: { name: "Vacant", profileSlug: null, photoUrl: null, bio: null, githubUrl: null, xUrl: null, linkedinUrl: null, visible: true } });
  await audit(v.id, "leadership.vacate", { type: "leadership", id: current.id }, { position: current.title, previousName: current.name });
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
  return c.json({ items: await db.mediaAsset.findMany({ orderBy: { createdAt: "desc" }, take: 100, select: { id: true, filename: true, originalName: true, mime: true, size: true, alt: true, uploaderId: true, createdAt: true } }) });
});
admin.delete("/media/:id", async (c) => {
  const v = need(c, "site.manage");
  const m = await db.mediaAsset.findUnique({ where: { id: c.req.param("id") }, select: { id: true, filename: true } });
  if (!m) throw new HttpError(404, "Asset not found.");
  // Deleting an image that is still shown leaves broken pictures behind (a team card lost its photo this way).
  const usedIn = await mediaInUse(m.filename);
  if (usedIn.length) throw new HttpError(409, `This image is still used in ${usedIn.join(", ")}. Replace or remove it there first.`);
  await db.mediaAsset.delete({ where: { id: m.id } });
  await fs.rm(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, path.basename(m.filename)), { force: true });
  await audit(v.id, "media.upload", { type: "media", id: m.filename }, { op: "delete" });
  return ok(c);
});

// ───────────── Audit log & email health ─────────────
admin.get("/audit", async (c) => {
  need(c, "audit.view");
  const q = c.req.query();
  const page = Math.max(1, Number(q.page) || 1);
  const [rows, total] = await Promise.all([db.auditLog.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 }), db.auditLog.count()]);
  const actors = new Map((await db.profile.findMany({ where: { userId: { in: rows.map((r) => r.actorId).filter(Boolean) as string[] } }, select: { userId: true, displayName: true } })).map((p) => [p.userId, p.displayName]));
  return c.json({ total, page, pages: Math.max(1, Math.ceil(total / 50)), items: rows.map((r) => ({ id: r.id, action: r.action, actor: r.actorId ? actors.get(r.actorId) ?? r.actorId : "system", targetType: r.targetType, targetId: r.targetId, meta: JSON.parse(r.meta || "{}"), createdAt: r.createdAt })) });
});

admin.get("/emails", async (c) => {
  need(c, "settings.manage");
  const rows = await db.emailOutbox.findMany({ where: { status: { in: ["failed", "queued"] } }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, toEmail: true, template: true, status: true, attempts: true, lastError: true, createdAt: true } });
  return c.json({ items: rows });
});

