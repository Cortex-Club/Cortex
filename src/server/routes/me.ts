import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCookie } from "hono/cookie";
import { HttpError, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import { generateSecret, verifyTotp } from "@/lib/totp";
import { DEFAULT_EMAIL_PREFS, PROFILE_INTERESTS } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { parseJson, parseList, toList } from "@/lib/utils";
import { randomToken, sha256 } from "@/lib/crypto";
import { body, need, needUser, ok, router } from "../core";
import { serializeProfile, profileInclude } from "../profiles";
import { UPLOAD_DIR, sniffImage } from "../media";
import { consumeSecondFactor, newRecoveryCodes, setupQr, twoFactorOff } from "../two-factor";

export const me = router();

const host = (allowed: string[]) => (v: string) => {
  try {
    const h = new URL(v).hostname.replace(/^www\./, "");
    return allowed.includes(h);
  } catch {
    return false;
  }
};
const optionalUrl = (hosts: string[], label: string) =>
  z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || host(hosts)(v), `Enter a full ${label} URL (https://…).`)
    .nullable()
    .optional();
const text = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable().optional();
const list = z.array(z.string().trim().min(1).max(40)).max(20).optional();

export const profileSchema = z.object({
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

me.get("/profile", async (c) => {
  const v = needUser(c);
  const p = await db.profile.findUniqueOrThrow({ where: { userId: v.id }, include: profileInclude });
  return c.json({ profile: serializeProfile(p, v), raw: { contactEmail: p.contactEmail, contactPhone: p.contactPhone, showEmail: p.showEmail, showPhone: p.showPhone, isPublic: p.isPublic } });
});

me.patch("/profile", async (c) => {
  const v = need(c, "profile.edit_own");
  const d = await body(c, profileSchema);
  const { skills, interests, divisionId, ...rest } = d;
  let savedInterests: string[] | undefined;
  if (interests !== undefined) {
    const current = await db.profile.findUniqueOrThrow({ where: { userId: v.id }, select: { interests: true } });
    const previouslySaved = new Set(parseList(current.interests));
    savedInterests = [...new Set(interests.map((interest) => interest.trim()).filter(Boolean))];
    const invalid = savedInterests.find((interest) => !PROFILE_INTERESTS.includes(interest as (typeof PROFILE_INTERESTS)[number]) && !previouslySaved.has(interest));
    if (invalid) throw new HttpError(422, "Choose an interest from the list.", { interests: `“${invalid}” is not an available interest.` });
  }
  if (divisionId) {
    if (!(await db.division.findUnique({ where: { id: divisionId } }))) throw new HttpError(422, "Unknown division.", { divisionId: "Pick one of the listed divisions." });
    if (!v.isMember && !v.isAdmin) throw new HttpError(403, "Only CORTEX members can choose a division.");
  }
  await db.profile.update({
    where: { userId: v.id },
    data: { ...rest, ...(skills ? { skills: toList(skills) } : {}), ...(savedInterests !== undefined ? { interests: toList(savedInterests) } : {}), ...(divisionId !== undefined ? { divisionId } : {}) },
  });
  return ok(c);
});

me.patch("/settings", async (c) => {
  const v = needUser(c);
  const d = await body(c, z.object({ discussions: z.boolean(), teams: z.boolean(), announcements: z.boolean(), moderation: z.boolean() }));
  await db.user.update({ where: { id: v.id }, data: { emailPrefs: JSON.stringify({ ...DEFAULT_EMAIL_PREFS, ...d }) } });
  return ok(c);
});

me.get("/settings", async (c) => {
  const v = needUser(c);
  const u = await db.user.findUniqueOrThrow({ where: { id: v.id } });
  return c.json({ emailPrefs: { ...DEFAULT_EMAIL_PREFS, ...parseJson(u.emailPrefs, {}) } });
});

// ── Image uploads (avatars, blog covers). Stored in the database and served by /media/[name]. ──
me.post("/upload", async (c) => {
  const v = need(c, "profile.edit_own");
  await rateLimit(`upload:${v.id}`, 20, 3600_000, "Upload limit reached. Try again later.");
  const contentLength = Number(c.req.header("content-length"));
  if (!Number.isFinite(contentLength) || contentLength <= 0) throw new HttpError(411, "A content length is required for uploads.");
  if (contentLength > 3.5 * 1024 * 1024) throw new HttpError(413, "Images must be 3 MB or smaller.");
  const form = await c.req.parseBody();
  const file = form["file"];
  if (!(file instanceof File)) throw new HttpError(422, "Choose an image to upload.");
  if (file.size > 3 * 1024 * 1024) throw new HttpError(413, "Images must be 3 MB or smaller.");
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniffImage(buf);
  if (!kind) throw new HttpError(415, "Only PNG, JPEG, WebP or GIF images are allowed.");
  const name = `${randomToken(12)}.${kind.ext}`;
  const asset = { filename: name, originalName: file.name.slice(0, 120), mime: kind.mime, size: file.size, uploaderId: v.id, alt: (form["alt"] as string | undefined)?.slice(0, 200) };
  try {
    await db.mediaAsset.create({ data: { ...asset, data: new Uint8Array(buf) } });
  } catch (error) {
    // Vercel's filesystem is per-instance and ephemeral: a disk fallback there "succeeds" and then the image
    // disappears. Fail loudly instead; the fix is applying the durable_uploads migration.
    if (process.env.VERCEL) {
      console.error("[upload] database storage failed", error);
      throw new HttpError(503, "Image storage is temporarily unavailable. Please try again later.");
    }
    // Local/self-hosted: keep uploads usable before the additive media column is migrated.
    await fs.mkdir(/*turbopackIgnore: true*/ UPLOAD_DIR, { recursive: true });
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, name), buf);
    await db.mediaAsset.create({ data: asset });
  }
  await audit(v.id, "media.upload", { type: "media", id: name });
  return c.json({ ok: true, url: `/media/${name}` });
});


// Disconnect Google/GitHub. Refused when it is the account's last way to sign in.
me.delete("/oauth/:provider", async (c) => {
  const v = needUser(c);
  const provider = c.req.param("provider");
  const [user, accounts] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: v.id }, select: { passwordHash: true } }),
    db.oAuthAccount.findMany({ where: { userId: v.id }, select: { provider: true } }),
  ]);
  if (!accounts.some((a) => a.provider === provider)) throw new HttpError(404, "That account is not connected.");
  if (!user.passwordHash && accounts.length === 1) throw new HttpError(409, "Set a password first, or this account would have no way to sign in.");
  await db.oAuthAccount.delete({ where: { userId_provider: { userId: v.id, provider } } });
  await audit(v.id, "auth.oauth_unlink", { type: "user", id: v.id }, { provider });
  return ok(c);
});

// ─── Two-factor login ───
// Turning 2FA on or off needs proof beyond the session cookie: the password to start, a live code to finish or stop.
const code = z.object({ code: z.string().trim().min(6).max(20) });

me.post("/2fa/setup", async (c) => {
  const v = needUser(c);
  await rateLimit(`2fa-setup:${v.id}`, 10, 3600_000);
  const d = await body(c, z.object({ password: z.string().max(128).default("") }));
  const user = await db.user.findUniqueOrThrow({ where: { id: v.id }, select: { email: true, passwordHash: true, totpEnabledAt: true } });
  if (user.totpEnabledAt) throw new HttpError(409, "Two-factor login is already on.");
  // An unverified account may be a squatter on someone else's address: it must never be able to lock the owner out.
  if (!v.emailVerified) throw new HttpError(403, "Please verify your email address first.");
  if (user.passwordHash) {
    if (!(await verifyPassword(d.password, user.passwordHash))) throw new HttpError(422, "Your password is incorrect.", { password: "Incorrect password." });
  } else {
    // Google/GitHub-only accounts have no password to re-check, so a stolen session cookie alone could otherwise
    // turn 2FA on and lock the owner out. Require a sign-in from the last 10 minutes: signing in again is the re-check.
    const token = getCookie(c, SESSION_COOKIE);
    const s = token ? await db.session.findUnique({ where: { tokenHash: sha256(token) }, select: { createdAt: true } }) : null;
    if (!s || Date.now() - s.createdAt.getTime() > 10 * 60_000) throw new HttpError(403, "For your security, sign out and sign in again with Google or GitHub, then set up two-factor login within 10 minutes.");
  }
  const secret = generateSecret();
  await db.user.update({ where: { id: v.id }, data: { totpSecret: secret, totpLastStep: null } });
  return ok(c, { secret, qr: await setupQr(user.email, secret) });
});

me.post("/2fa/enable", async (c) => {
  const v = needUser(c);
  await rateLimit(`2fa-enable:${v.id}`, 10, 15 * 60_000, "Too many incorrect codes. Try again in a few minutes.");
  const d = await body(c, code);
  const user = await db.user.findUniqueOrThrow({ where: { id: v.id }, select: { totpSecret: true, totpEnabledAt: true } });
  if (user.totpEnabledAt) throw new HttpError(409, "Two-factor login is already on.");
  if (!user.totpSecret) throw new HttpError(409, "Start the setup again.");
  const step = verifyTotp(user.totpSecret, d.code, null);
  if (step === null) throw new HttpError(422, "That code is not right. Check the time on your phone and try again.", { code: "Incorrect code." });
  const { codes, hashes } = newRecoveryCodes();
  await db.user.update({ where: { id: v.id }, data: { totpEnabledAt: new Date(), totpLastStep: step, recoveryCodes: hashes } });
  await audit(v.id, "auth.2fa_enable", { type: "user", id: v.id });
  return ok(c, { recoveryCodes: codes });
});

me.post("/2fa/disable", async (c) => {
  const v = needUser(c);
  await rateLimit(`2fa-check:${v.id}`, 10, 15 * 60_000, "Too many incorrect codes. Try again in a few minutes.");
  const d = await body(c, code);
  if (!(await consumeSecondFactor(v.id, d.code))) throw new HttpError(422, "That code is not right.", { code: "Incorrect code." });
  await db.user.update({ where: { id: v.id }, data: twoFactorOff });
  await audit(v.id, "auth.2fa_disable", { type: "user", id: v.id });
  return ok(c);
});

me.post("/2fa/recovery-codes", async (c) => {
  const v = needUser(c);
  await rateLimit(`2fa-check:${v.id}`, 10, 15 * 60_000, "Too many incorrect codes. Try again in a few minutes.");
  const d = await body(c, code);
  if (!(await consumeSecondFactor(v.id, d.code))) throw new HttpError(422, "That code is not right.", { code: "Incorrect code." });
  const { codes, hashes } = newRecoveryCodes();
  await db.user.update({ where: { id: v.id }, data: { recoveryCodes: hashes } });
  await audit(v.id, "auth.2fa_recovery_codes", { type: "user", id: v.id });
  return ok(c, { recoveryCodes: codes });
});
