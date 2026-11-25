import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/auth";
import { PROFILE_INTERESTS } from "@/lib/constants";
import { isAvatarPath } from "@/lib/avatars";
import { deleteUnusedMedia } from "./media";
import { parseList, slugify, toList, uniqueSlug } from "@/lib/utils";

// Profile edits shared by the owner (PATCH /api/me/profile, POST /api/me/welcome) and admins
// (PATCH /api/admin/users/:id/profile): one schema, one set of checks, one write.

const host = (allowed: string[]) => (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && allowed.includes(u.hostname.replace(/^www\./, ""));
  } catch {
    return false;
  }
};
const optionalUrl = (hosts: string[], label: string) =>
  z.string().trim().max(200).transform((v) => (v === "" ? null : v)).refine((v) => v === null || host(hosts)(v), `Enter a full ${label} URL (https://…).`).nullable().optional();
const text = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable().optional();
const list = z.array(z.string().trim().min(1).max(40)).max(20).optional();

/** Usernames are the profile URL (/members/<username>), so they stay URL-safe and never shadow a page. */
const RESERVED = new Set(["admin", "administrator", "api", "cortex", "dashboard", "help", "login", "logout", "me", "members", "new", "null", "register", "root", "settings", "support", "system", "undefined", "welcome"]);
export const USERNAME_RULE = "3–30 lowercase letters, numbers or hyphens, starting and ending with a letter or number.";
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/, USERNAME_RULE)
  .refine((u) => !u.includes("--"), USERNAME_RULE)
  .refine((u) => !RESERVED.has(u), "That username is reserved.");

export const profileSchema = z.object({
  username: usernameSchema.optional(),
  displayName: z.string().trim().min(2).max(80).optional(),
  branch: text(60),
  academicYear: text(40),
  bio: text(600),
  skills: list,
  interests: list,
  githubUrl: optionalUrl(["github.com"], "GitHub"),
  xUrl: optionalUrl(["x.com", "twitter.com"], "X"),
  linkedinUrl: optionalUrl(["linkedin.com"], "LinkedIn"),
  contactEmail: z.string().trim().max(200).transform((v) => (v === "" ? null : v)).refine((v) => v === null || /^\S+@\S+\.\S+$/.test(v), "Enter a valid email.").nullable().optional(),
  contactPhone: text(30),
  showEmail: z.boolean().optional(),
  showPhone: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  divisionId: z.string().nullable().optional(),
  avatarUrl: z.string().max(200).refine(isAvatarPath, "Invalid image.").nullable().optional(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

/** A username generated for a new account (sign-up, Google/GitHub): never reserved, never longer than a chosen one. */
export const newUsername = (base: string) => uniqueSlug(slugify(base, 26), async (s) => RESERVED.has(s) || !(await usernameAvailable(s)));

/**
 * Is this username free for `userId`? Homepage positions link to a profile by username, so a name that a
 * position still points at stays taken even with no profile behind it: otherwise whoever claimed it next would
 * inherit the title ("Vice President") and the homepage slot.
 */
export async function usernameAvailable(username: string, userId?: string) {
  const [p, linked] = await Promise.all([
    db.profile.findUnique({ where: { slug: username }, select: { userId: true } }),
    db.leadershipEntry.findFirst({ where: { profileSlug: username }, select: { id: true } }),
  ]);
  if (p) return p.userId === userId;
  return !linked;
}

/**
 * Validate and save a profile edit. `canPickDivision` is the caller's right to set a division; `extra` lets
 * the welcome step write its own columns in the same update.
 */
export async function updateProfile(userId: string, d: ProfileInput, opts: { canPickDivision: boolean; by?: string; extra?: { onboardingAnswers?: string; onboardedAt?: Date } }) {
  const { skills, interests, divisionId, username, ...rest } = d;
  const current = await db.profile.findUniqueOrThrow({ where: { userId }, select: { slug: true, interests: true, avatarUrl: true } });
  let savedInterests: string[] | undefined;
  if (interests !== undefined) {
    const previouslySaved = new Set(parseList(current.interests));
    savedInterests = [...new Set(interests.map((i) => i.trim()).filter(Boolean))];
    const invalid = savedInterests.find((i) => !PROFILE_INTERESTS.includes(i as (typeof PROFILE_INTERESTS)[number]) && !previouslySaved.has(i));
    if (invalid) throw new HttpError(422, "Choose an interest from the list.", { interests: `“${invalid}” is not an available interest.` });
  }
  if (divisionId) {
    if (!(await db.division.findUnique({ where: { id: divisionId } }))) throw new HttpError(422, "Unknown division.", { divisionId: "Pick one of the listed divisions." });
    if (!opts.canPickDivision) throw new HttpError(403, "Only CORTEX members can choose a division.");
  }
  const rename = username !== undefined && username !== current.slug;
  if (rename && !(await usernameAvailable(username, userId))) throw new HttpError(409, "That username is taken.", { username: "That username is taken. Try another." });

  const data = {
    ...rest,
    ...opts.extra,
    ...(rename ? { slug: username } : {}),
    ...(skills ? { skills: toList(skills) } : {}),
    ...(savedInterests !== undefined ? { interests: toList(savedInterests) } : {}),
    ...(divisionId !== undefined ? { divisionId } : {}),
    // Any explicit photo change (even removing it) is the member's choice: stop importing Google/GitHub photos.
    ...(rest.avatarUrl !== undefined && rest.avatarUrl !== current.avatarUrl ? { avatarChosenAt: new Date() } : {}),
  };
  try {
    await db.$transaction([
      db.profile.update({ where: { userId }, data }),
      // Homepage positions link to a profile by username: follow the rename so the link survives.
      ...(rename ? [db.leadershipEntry.updateMany({ where: { profileSlug: current.slug }, data: { profileSlug: username } })] : []),
    ]);
  } catch (e) {
    // Two people claiming the same name at once: the unique index decides.
    if (rename && (e as { code?: string }).code === "P2002") throw new HttpError(409, "That username is taken.", { username: "That username is taken. Try another." });
    throw e;
  }
  // A replaced or removed photo leaves nothing behind: its upload goes once nothing else shows it. An admin may have
  // uploaded it for them (by), so either uploader counts.
  if (rest.avatarUrl !== undefined && rest.avatarUrl !== current.avatarUrl) await deleteUnusedMedia(current.avatarUrl, [userId, ...(opts.by ? [opts.by] : [])]);
  return { username: rename ? username : current.slug };
}

/** Answers to admin-managed questions (the join form or the welcome step), checked against the active list. */
// An unanswered optional select arrives as null; checkboxes arrive as a list.
export const answersSchema = z.record(z.string(), z.union([z.string().max(5000), z.array(z.string().max(200)).max(50)]).nullable()).default({});

type Question = { key: string; label: string; type: string; options: string; required: boolean; min: number | null; max: number | null };

/** One answer checked against its question's type and limits: the stored text, "" for no answer, or an error message. */
export function checkAnswer(f: Question, raw: string | string[] | null | undefined): { value: string } | { error: string } {
  const opts = parseList(f.options);
  const { min, max } = f;
  if (f.type === "checkbox") {
    const picked = [...new Set((Array.isArray(raw) ? raw : []).map((s) => s.trim()).filter(Boolean))];
    if (picked.some((p) => !opts.includes(p))) return { error: "Choose from the listed options." };
    if (!picked.length) return f.required ? { error: "This question is required." } : { value: "" };
    if (min && picked.length < min) return { error: `Pick at least ${min}.` };
    if (max && picked.length > max) return { error: `Pick at most ${max}.` };
    return { value: picked.join(", ") };
  }
  if (Array.isArray(raw)) return { error: "Enter a single answer." };
  const val = (raw ?? "").trim();
  if (!val) return f.required ? { error: "This question is required." } : { value: "" };
  switch (f.type) {
    case "select":
    case "radio":
      return opts.includes(val) ? { value: val } : { error: "Choose one of the options." };
    case "number": {
      const n = Number(val);
      if (!Number.isFinite(n)) return { error: "Enter a number." };
      if (min !== null && n < min) return { error: `Enter ${min} or more.` };
      if (max !== null && n > max) return { error: `Enter ${max} or less.` };
      return { value: String(n) };
    }
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) && val.length <= 200 ? { value: val } : { error: "Enter a valid email address." };
    case "url":
      try {
        const u = new URL(val);
        if ((u.protocol === "https:" || u.protocol === "http:") && val.length <= 500) return { value: val };
      } catch { /* fall through */ }
      return { error: "Enter a full link starting with https://" };
    case "phone":
      return /^\+?[\d\s()-]+$/.test(val) && /^\d{7,15}$/.test(val.replace(/\D/g, "")) ? { value: val } : { error: "Enter a valid phone number (7–15 digits)." };
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(val) && !Number.isNaN(Date.parse(val)) ? { value: val } : { error: "Enter a valid date." };
    default: { // text, textarea
      if (min && val.length < min) return { error: `Write at least ${min} characters (you have ${val.length}).` };
      const cap = Math.min(max ?? 2000, 5000);
      if (val.length > cap) return { error: `Keep it under ${cap} characters (you have ${val.length}).` };
      return { value: val };
    }
  }
}

/** Answers to admin-managed questions (the join form or the welcome step), checked against the active list. */
export async function checkAnswers(form: "join" | "welcome", answers: Record<string, string | string[] | null>) {
  const questions = await db.applicationField.findMany({ where: { active: true, form } });
  const out: Record<string, string> = {};
  const errors: Record<string, string> = {};
  for (const f of questions) {
    const r = checkAnswer(f, answers[f.key]);
    if ("error" in r) errors[`answers.${f.key}`] = r.error;
    else if (r.value) out[f.key] = r.value;
  }
  if (Object.keys(errors).length) throw new HttpError(422, "Please check the highlighted fields.", errors);
  return out;
}
