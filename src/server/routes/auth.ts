import { z } from "zod";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { db } from "@/lib/db";
import { HttpError, SESSION_COOKIE, createSession, destroySession, grantRole, hashPassword, sessionCookieOptions, verifyPassword } from "@/lib/auth";
import { appUrl, uniqueSlug } from "@/lib/utils";
import { randomToken, sha256 } from "@/lib/crypto";
import { sendTemplate } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { body, clientIp, needUser, ok, router, viewerOf } from "../core";

export const auth = router();

const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number.");
const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(200);

let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= hashPassword("not-a-real-password-0"));

async function issueToken(userId: string, type: "verify" | "reset", ttlMs: number) {
  const token = randomToken();
  await db.emailToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } });
  await db.emailToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) } });
  return token;
}

async function startSession(c: Parameters<typeof setCookie>[0], userId: string) {
  const s = await createSession(userId, c.req.header("user-agent"));
  setCookie(c, SESSION_COOKIE, s.token, sessionCookieOptions(s.expiresAt));
}

auth.post("/register", async (c) => {
  await rateLimit(`register:${clientIp(c)}`, 8, 3600_000);
  const d = await body(c, z.object({ name: z.string().trim().min(2, "Enter your name.").max(80), email, password }));
  if (await db.user.findUnique({ where: { email: d.email } })) throw new HttpError(409, "An account with this email already exists.", { email: "Already registered — try signing in." });

  const slug = await uniqueSlug(d.name, async (s) => !!(await db.profile.findUnique({ where: { slug: s } })));
  const user = await db.user.create({
    data: { email: d.email, passwordHash: await hashPassword(d.password), profile: { create: { slug, displayName: d.name } } },
  });
  await grantRole(user.id, "user");
  const token = await issueToken(user.id, "verify", 24 * 3600_000);
  sendTemplate(user.email, "verifyEmail", { name: d.name, url: `${appUrl()}/verify-email?token=${token}` });
  await audit(user.id, "auth.register", { type: "user", id: user.id });
  await startSession(c, user.id);
  return ok(c, { next: "/verify-email" });
});

auth.post("/login", async (c) => {
  const d = await body(c, z.object({ email, password: z.string().min(1).max(128) }));
  // Per-IP cap stops one address spraying passwords across many accounts; per-account cap stops targeted guessing.
  await rateLimit(`login-ip:${clientIp(c)}`, 50, 15 * 60_000, "Too many sign-in attempts. Try again in a few minutes.");
  await rateLimit(`login:${clientIp(c)}:${d.email}`, 8, 15 * 60_000, "Too many sign-in attempts. Try again in a few minutes.");
  const user = await db.user.findUnique({ where: { email: d.email }, include: { profile: { select: { slug: true } } } });
  // Constant-ish work either way so response timing does not reveal whether the account exists.
  const valid = await verifyPassword(d.password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !valid) throw new HttpError(401, "Incorrect email or password.");
  if (user.accountStatus !== "active") throw new HttpError(403, "This account has been restricted. Contact the society if you think this is a mistake.");
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await startSession(c, user.id);
  return ok(c, { verified: !!user.emailVerifiedAt, profileSlug: user.profile?.slug ?? null });
});

auth.post("/logout", async (c) => {
  const t = getCookie(c, SESSION_COOKIE);
  if (t) await destroySession(t);
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return ok(c);
});

auth.get("/me", (c) => {
  const v = viewerOf(c);
  if (!v) return c.json({ user: null });
  return c.json({ user: { id: v.id, name: v.name, slug: v.slug, email: v.email, emailVerified: v.emailVerified, membership: v.membership, roles: v.roles, permissions: [...v.perms] } });
});

auth.post("/verify", async (c) => {
  const { token } = await body(c, z.object({ token: z.string().min(10).max(200) }));
  const t = await db.emailToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!t || t.type !== "verify" || t.usedAt || t.expiresAt < new Date()) throw new HttpError(400, "This verification link is invalid or has expired. Request a new one.");
  await db.$transaction([
    db.emailToken.update({ where: { id: t.id }, data: { usedAt: new Date() } }),
    db.user.update({ where: { id: t.userId }, data: { emailVerifiedAt: new Date() } }),
  ]);
  return ok(c);
});

auth.post("/resend-verification", async (c) => {
  const v = needUser(c);
  if (v.emailVerified) return ok(c, { already: true });
  await rateLimit(`resend:${v.id}`, 3, 3600_000, "Verification email already sent a few times. Check your inbox and spam folder.");
  const token = await issueToken(v.id, "verify", 24 * 3600_000);
  sendTemplate(v.email, "verifyEmail", { name: v.name, url: `${appUrl()}/verify-email?token=${token}` });
  return ok(c);
});

auth.post("/forgot-password", async (c) => {
  const d = await body(c, z.object({ email }));
  await rateLimit(`forgot:${clientIp(c)}`, 6, 3600_000);
  const user = await db.user.findUnique({ where: { email: d.email }, include: { profile: true } });
  if (user && user.accountStatus === "active") {
    const token = await issueToken(user.id, "reset", 3600_000);
    sendTemplate(user.email, "resetPassword", { name: user.profile?.displayName ?? "there", url: `${appUrl()}/reset-password?token=${token}` });
  }
  return ok(c); // identical response whether or not the account exists
});

auth.post("/reset-password", async (c) => {
  const d = await body(c, z.object({ token: z.string().min(10).max(200), password }));
  const t = await db.emailToken.findUnique({ where: { tokenHash: sha256(d.token) } });
  if (!t || t.type !== "reset" || t.usedAt || t.expiresAt < new Date()) throw new HttpError(400, "This reset link is invalid or has expired. Request a new one.");
  await db.$transaction([
    db.emailToken.update({ where: { id: t.id }, data: { usedAt: new Date() } }),
    db.user.update({ where: { id: t.userId }, data: { passwordHash: await hashPassword(d.password), emailVerifiedAt: new Date() } }),
    db.session.deleteMany({ where: { userId: t.userId } }), // sign out everywhere
  ]);
  return ok(c);
});

auth.post("/change-password", async (c) => {
  const v = needUser(c);
  const d = await body(c, z.object({ current: z.string().min(1), next: password }));
  const user = await db.user.findUniqueOrThrow({ where: { id: v.id } });
  if (!(await verifyPassword(d.current, user.passwordHash))) throw new HttpError(422, "Your current password is incorrect.", { current: "Incorrect password." });
  const keep = getCookie(c, SESSION_COOKIE);
  await db.user.update({ where: { id: v.id }, data: { passwordHash: await hashPassword(d.next) } });
  await db.session.deleteMany({ where: { userId: v.id, ...(keep ? { NOT: { tokenHash: sha256(keep) } } : {}) } });
  return ok(c);
});
