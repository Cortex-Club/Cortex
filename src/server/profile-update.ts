import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/auth";
import { PROFILE_INTERESTS } from "@/lib/constants";
import { parseList, toList } from "@/lib/utils";

// Profile edits shared by the owner (PATCH /api/me/profile, POST /api/me/welcome) and admins
// (PATCH /api/admin/users/:id/profile): one schema, one set of checks, one write.

const host = (allowed: string[]) => (v: string) => {
  try {
    return allowed.includes(new URL(v).hostname.replace(/^www\./, ""));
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
  contactEmail: z.string().trim().max(200).transform((v) => (v === "" ? null : v)).refine((v) => v === null || /^\S+@\S+\.\S+$/.test(v), "Enter a valid email.").nullable().optional(),
  contactPhone: text(30),
  showEmail: z.boolean().optional(),
  showPhone: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  divisionId: z.string().nullable().optional(),
  avatarUrl: z.string().max(200).regex(/^\/media\/[a-zA-Z0-9_-]+\.(png|jpg|webp|gif)$/, "Invalid image.").nullable().optional(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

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
export async function updateProfile(userId: string, d: ProfileInput, opts: { canPickDivision: boolean; extra?: { onboardingAnswers?: string; onboardedAt?: Date } }) {
  const { skills, interests, divisionId, username, ...rest } = d;
  const current = await db.profile.findUniqueOrThrow({ where: { userId }, select: { slug: true, interests: true } });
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
  return { username: rename ? username : current.slug };
}

/** Answers to admin-managed questions (the join form or the welcome step), checked against the active list. */
export async function checkAnswers(form: "join" | "welcome", answers: Record<string, string | null>) {
  const questions = await db.applicationField.findMany({ where: { active: true, form } });
  const out: Record<string, string> = {};
  for (const f of questions) {
    const val = (answers[f.key] ?? "").trim();
    if (f.required && !val) throw new HttpError(422, "Please check the highlighted fields.", { [`answers.${f.key}`]: `${f.label} is required.` });
    if (f.type === "select" && val && !parseList(f.options).includes(val)) throw new HttpError(422, "Please check the highlighted fields.", { [`answers.${f.key}`]: "Choose one of the options." });
    if (val) out[f.key] = val;
  }
  return out;
}
