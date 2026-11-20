import { z } from "zod";
import { db } from "@/lib/db";
import { deleteCookie, getCookie } from "hono/cookie";
import { HttpError, SESSION_COOKIE, sessionIsFresh, verifyPassword } from "@/lib/auth";
import { generateSecret, verifyTotp } from "@/lib/totp";
import { DEFAULT_EMAIL_PREFS } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { parseJson } from "@/lib/utils";
import { body, need, needUser, ok, router } from "../core";
import { serializeProfile, profileInclude } from "../profiles";
import { USERNAME_RULE, checkAnswers, profileSchema, updateProfile, usernameAvailable, usernameSchema, answersSchema } from "../profile-update";
import { sniffImage, storeImage } from "../media";
import { consumeSecondFactor, newRecoveryCodes, setupQr, twoFactorOff } from "../two-factor";
import { deleteAccount, exportAccount } from "../account";

const UPLOAD_QUOTA = 60 * 1024 * 1024; // 60 MB of images per account

export const me = router();

me.get("/profile", async (c) => {
  const v = needUser(c);
  const p = await db.profile.findUniqueOrThrow({ where: { userId: v.id }, include: profileInclude });
  return c.json({ profile: serializeProfile(p, v), raw: { contactEmail: p.contactEmail, contactPhone: p.contactPhone, showEmail: p.showEmail, showPhone: p.showPhone, isPublic: p.isPublic } });
});

me.patch("/profile", async (c) => {
  const v = need(c, "profile.edit_own");
  const d = await body(c, profileSchema);
  const r = await updateProfile(v.id, d, { canPickDivision: v.isMember || v.isAdmin });
  return ok(c, r);
});

/** Live hint for the username field. Rate-limited so it cannot be used to list every account. */
me.get("/username-available", async (c) => {
  const v = needUser(c);
  await rateLimit(`username-check:${v.id}`, 120, 10 * 60_000, "Too many checks. Try again in a few minutes.");
  const parsed = usernameSchema.safeParse(c.req.query("u") ?? "");
  if (!parsed.success) return c.json({ available: false, reason: parsed.error.issues[0]?.message ?? USERNAME_RULE });
  const available = await usernameAvailable(parsed.data, v.id);
  return c.json({ available, reason: available ? null : "That username is taken." });
});

/** The one-time welcome step: core profile fields plus the admin-managed welcome questions. */
me.post("/welcome", async (c) => {
  const v = need(c, "profile.edit_own");
  const d = await body(c, profileSchema.extend({ answers: answersSchema }));
  const { answers, ...profile } = d;
  const saved = await checkAnswers("welcome", answers);
  const r = await updateProfile(v.id, profile, { canPickDivision: v.isMember || v.isAdmin, extra: { onboardingAnswers: JSON.stringify(saved), onboardedAt: new Date() } });
  return ok(c, r);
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
  // Uploads live in the shared database: cap what one account can store in total, not just per hour.
  // ponytail: per-account only; a global cap or orphan cleanup comes next if many accounts are abused.
  const stored = await db.mediaAsset.aggregate({ where: { uploaderId: v.id }, _sum: { size: true } });
  if ((stored._sum.size ?? 0) + buf.length > UPLOAD_QUOTA) throw new HttpError(413, "You have reached your image storage limit. Ask an admin to remove old images.");
  const name = await storeImage(buf, kind, { originalName: file.name, uploaderId: v.id, alt: form["alt"] as string | undefined });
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

/**
 * Proof beyond the session cookie before a drastic change: the password, or, for Google/GitHub-only accounts that
 * have none, a sign-in from the last 10 minutes (signing in again is the re-check). Otherwise a stolen session
 * alone could lock the owner out or erase their account.
 */
async function reconfirm(c: Parameters<typeof getCookie>[0], passwordHash: string | null, password: string, action: string) {
  if (passwordHash) {
    if (!(await verifyPassword(password, passwordHash))) throw new HttpError(422, "Your password is incorrect.", { password: "Incorrect password." });
    return;
  }
  if (!(await sessionIsFresh(getCookie(c, SESSION_COOKIE)))) throw new HttpError(403, `For your security, sign out and sign in again with Google or GitHub, then ${action} within 10 minutes.`);
}

// ─── Your data ───
me.get("/export", async (c) => {
  const v = needUser(c);
  await rateLimit(`export:${v.id}`, 5, 3600_000, "You downloaded your data a few times already. Try again in an hour.");
  const data = await exportAccount(v.id);
  await audit(v.id, "account.export", { type: "user", id: v.id });
  c.header("Content-Disposition", `attachment; filename="cortex-data-${new Date().toISOString().slice(0, 10)}.json"`);
  c.header("Cache-Control", "no-store");
  return c.json(data);
});

me.post("/delete", async (c) => {
  const v = needUser(c);
  await rateLimit(`delete:${v.id}`, 10, 3600_000);
  const d = await body(c, z.object({ confirm: z.literal("delete my account", { error: 'Type "delete my account" to confirm.' }), password: z.string().max(128).default(""), code: z.string().trim().max(20).default("") }));
  const user = await db.user.findUniqueOrThrow({ where: { id: v.id }, select: { passwordHash: true, totpEnabledAt: true } });
  await reconfirm(c, user.passwordHash, d.password, "delete your account");
  if (user.totpEnabledAt && !(await consumeSecondFactor(v.id, d.code))) throw new HttpError(422, "Enter a current code from your authenticator app.", { code: "Incorrect code." });
  await deleteAccount(v.id);
  await audit(v.id, "account.delete", { type: "user", id: v.id });
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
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
  await reconfirm(c, user.passwordHash, d.password, "set up two-factor login");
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
