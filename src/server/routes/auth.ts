import { z } from "zod";
import { after } from "next/server";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { db } from "@/lib/db";
import { HttpError, SESSION_COOKIE, createSession, destroySession, grantRole, hashPassword, sessionCookieOptions, sessionIsFresh, verifyPassword } from "@/lib/auth";
import { appUrl, describeDevice, safePath } from "@/lib/utils";
import { importAvatar } from "../media";
import { newUsername } from "../profile-update";
import { authUrl, fetchIdentity, isProvider, type Identity, type Provider } from "@/lib/oauth";
import { randomToken, safeEqual, sha256 } from "@/lib/crypto";
import { sendTemplate } from "@/lib/email";
import { clearLimit, rateLimit, refundLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { consumeSecondFactor, twoFactorOff } from "../two-factor";
import { body, clientIp, needUser, ok, router, viewerOf } from "../core";

export const auth = router();

const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128)
  // bcrypt ignores everything past 72 bytes; refuse rather than silently store a weaker password than typed.
  .refine((p) => Buffer.byteLength(p, "utf8") <= 72, "Use at most 72 bytes (about 72 plain characters).")
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number.")
  .refine((p) => !/^(password\d+|123456789\w*)$/i.test(p.trim()), "Please choose a less common password.");
const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(200);

const LOGIN_ACCOUNT_FAILURES = 30; // per account per 15 minutes, from any number of IPs
const loginAccountKey = (email: string) => `login-acct:${email}`;

let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= hashPassword("not-a-real-password-0"));

async function issueToken(userId: string, type: "verify" | "reset" | "mfa", ttlMs: number) {
  const token = randomToken();
  await db.emailToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } });
  await db.emailToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) } });
  return token;
}

async function startSession(c: Parameters<typeof setCookie>[0], userId: string) {
  const ua = c.req.header("user-agent") ?? "";
  // A sign-in from a browser this account has no live session on is worth telling the owner about. The very first
  // session (just registered, or every device signed out) is not: there is nothing to compare it with.
  const live = await db.session.findMany({ where: { userId, expiresAt: { gt: new Date() } }, select: { userAgent: true } });
  const s = await createSession(userId, ua);
  setCookie(c, SESSION_COOKIE, s.token, sessionCookieOptions(s.expiresAt));
  if (live.length && !live.some((x) => x.userAgent === ua.slice(0, 200))) {
    const u = await db.user.findUnique({ where: { id: userId }, select: { email: true, profile: { select: { displayName: true } } } });
    if (u) sendTemplate(u.email, "newSignIn", { name: u.profile?.displayName ?? "there", device: describeDevice(ua), when: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long", timeStyle: "short" }) + " IST" }, `signin:${sha256(s.token)}`);
  }
}

// Between a correct password (or provider sign-in) and the authenticator code, the browser holds only this
// short-lived, single-use ticket, never a session.
const MFA_COOKIE = "cortex_mfa";
const MFA_PATH = "/api/auth";

/**
 * Finishes a first-factor sign-in. Without 2FA it starts the session and returns `target`; with 2FA it hands out
 * the pending ticket and returns the code page instead, so no route that signs someone in can skip the second step.
 */
async function finishSignIn(c: Parameters<typeof setCookie>[0], user: { id: string; totpEnabledAt: Date | null }, target: string) {
  // A new account answers the welcome questions (username, branch, year…) once, before going on.
  const profile = await db.profile.findUnique({ where: { userId: user.id }, select: { onboardedAt: true } });
  if (profile && !profile.onboardedAt && !target.startsWith("/welcome")) target = `/welcome?next=${encodeURIComponent(target)}`;
  if (!user.totpEnabledAt) {
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await startSession(c, user.id);
    return target;
  }
  const ticket = await issueToken(user.id, "mfa", 5 * 60_000);
  setCookie(c, MFA_COOKIE, ticket, { ...sessionCookieOptions(new Date(Date.now() + 5 * 60_000)), path: MFA_PATH });
  return `/login/2fa?next=${encodeURIComponent(target)}`;
}

auth.post("/register", async (c) => {
  await rateLimit(`register:${clientIp(c)}`, 8, 3600_000);
  const d = await body(c, z.object({ name: z.string().trim().min(2, "Enter your name.").max(80), email, password }));
  if (await db.user.findUnique({ where: { email: d.email } })) throw new HttpError(409, "An account with this email already exists.", { email: "Already registered — try signing in." });

  const slug = await newUsername(d.name);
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
  const d = await body(c, z.object({ email, password: z.string().min(1).max(128), next: z.string().max(500).optional() }));
  // Per-IP cap stops one address spraying passwords across many accounts; the IP+account cap stops one address
  // hammering one account. The account-only cap stops guessing spread across many IPs. Each attempt reserves a slot
  // atomically BEFORE the password check (so a parallel burst cannot overshoot), and a successful sign-in refunds it,
  // so only failures accumulate; a password reset clears it, so a stranger who trips it cannot keep the owner out.
  await rateLimit(`login-ip:${clientIp(c)}`, 50, 15 * 60_000, "Too many sign-in attempts. Try again in a few minutes.");
  await rateLimit(`login:${clientIp(c)}:${d.email}`, 8, 15 * 60_000, "Too many sign-in attempts. Try again in a few minutes.");
  await rateLimit(loginAccountKey(d.email), LOGIN_ACCOUNT_FAILURES, 15 * 60_000, "Too many failed sign-in attempts for this account. Reset your password to sign in now, or try again in a few minutes.");
  const user = await db.user.findUnique({ where: { email: d.email }, include: { profile: { select: { slug: true } } } });
  // Constant-ish work either way so response timing does not reveal whether the account exists.
  // An account without a password (Google/GitHub only) never matches; the dummy compare only evens out timing.
  const valid = user?.passwordHash ? await verifyPassword(d.password, user.passwordHash) : (await verifyPassword(d.password, await dummyHash()), false);
  if (!user || !valid) throw new HttpError(401, "Incorrect email or password."); // the reserved slot stays used
  await refundLimit(loginAccountKey(d.email));
  if (user.accountStatus !== "active") throw new HttpError(403, "This account has been restricted. Contact the society if you think this is a mistake.");
  const slug = user.profile?.slug ?? null;
  // The login page may ask to land on the member's own profile before it knows the slug.
  const target = safePath(d.next?.replace("{profileSlug}", slug ? encodeURIComponent(slug) : "")) ?? "/dashboard";
  const dest = await finishSignIn(c, user, target);
  return ok(c, { verified: !!user.emailVerifiedAt, profileSlug: slug, dest, twoFactor: !!user.totpEnabledAt });
});

// Second step of a 2FA sign-in: the pending ticket from finishSignIn plus an authenticator or recovery code.
auth.post("/login/2fa", async (c) => {
  const { code } = await body(c, z.object({ code: z.string().trim().min(6).max(20) }));
  const ticket = getCookie(c, MFA_COOKIE);
  const t = ticket ? await db.emailToken.findUnique({ where: { tokenHash: sha256(ticket) } }) : null;
  if (!t || t.type !== "mfa" || t.usedAt || t.expiresAt < new Date()) throw new HttpError(401, "Your sign-in timed out. Enter your password again.");
  await rateLimit(`mfa:${t.userId}`, 10, 15 * 60_000, "Too many incorrect codes. Try again in a few minutes.");
  if (!(await consumeSecondFactor(t.userId, code))) throw new HttpError(401, "That code is not right. Check your authenticator app and try again.", { code: "Incorrect code." });
  // Single use: claim the ticket atomically, so a replayed request cannot open a second session.
  const claimed = await db.emailToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) throw new HttpError(401, "Your sign-in timed out. Enter your password again.");
  deleteCookie(c, MFA_COOKIE, { path: MFA_PATH });
  const user = await db.user.findUniqueOrThrow({ where: { id: t.userId } });
  if (user.accountStatus !== "active") throw new HttpError(403, "This account has been restricted. Contact the society if you think this is a mistake.");
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await startSession(c, user.id);
  return ok(c);
});

auth.post("/logout", async (c) => {
  const t = getCookie(c, SESSION_COOKIE);
  if (t) await destroySession(t);
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return ok(c);
});

// Ends every session except this one (a lost phone, a shared computer).
auth.post("/logout-others", async (c) => {
  const v = needUser(c);
  const keep = getCookie(c, SESSION_COOKIE);
  const { count } = await db.session.deleteMany({ where: { userId: v.id, ...(keep ? { NOT: { tokenHash: sha256(keep) } } : {}) } });
  return ok(c, { ended: count });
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
  // The link proves the inbox; the session proves the registrant. Requiring both means a stranger who registered
  // someone else's address can never get it verified with their password still attached (account pre-hijacking).
  const v = viewerOf(c);
  if (!v) throw new HttpError(401, "Sign in to the account you created to finish verifying.");
  if (v.id !== t.userId) throw new HttpError(403, "This link belongs to a different account. Sign out, then sign in to that account.");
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
  // The address may belong to a stranger (anyone can register any address), so cap what it receives per day too.
  await rateLimit(`resend-day:${v.id}`, 6, 24 * 3600_000, "Verification email already sent several times today. Check your inbox and spam folder.");
  const token = await issueToken(v.id, "verify", 24 * 3600_000);
  sendTemplate(v.email, "verifyEmail", { name: v.name, url: `${appUrl()}/verify-email?token=${token}` });
  return ok(c);
});

auth.post("/forgot-password", async (c) => {
  const d = await body(c, z.object({ email }));
  await rateLimit(`forgot:${clientIp(c)}`, 6, 3600_000);
  const user = await db.user.findUnique({ where: { email: d.email }, include: { profile: true } });
  // The per-IP cap does not stop someone with many IPs from flooding one inbox. While the last link is under 15
  // minutes old and unused, send nothing new and keep that link valid: at most ~4 mails an hour, and a stranger can
  // never leave the owner without a working link (a fixed daily cap could be burned to block recovery).
  const recent = user && await db.emailToken.findFirst({ where: { userId: user.id, type: "reset", usedAt: null, createdAt: { gt: new Date(Date.now() - 15 * 60_000) } }, select: { id: true } });
  if (!recent && user && user.accountStatus === "active") {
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
  // The owner just proved control of the inbox: lift any lockout a stranger caused by failing logins on purpose.
  const owner = await db.user.findUnique({ where: { id: t.userId }, select: { email: true } });
  if (owner) await clearLimit(loginAccountKey(owner.email));
  return ok(c);
});

auth.post("/change-password", async (c) => {
  const v = needUser(c);
  const d = await body(c, z.object({ current: z.string().min(1), next: password }));
  const user = await db.user.findUniqueOrThrow({ where: { id: v.id } });
  // Google/GitHub-only accounts have no password: they set their first one through the emailed reset link, so a
  // stolen session alone cannot add a password.
  if (!user.passwordHash || !(await verifyPassword(d.current, user.passwordHash))) throw new HttpError(422, "Your current password is incorrect.", { current: "Incorrect password." });
  const keep = getCookie(c, SESSION_COOKIE);
  await db.user.update({ where: { id: v.id }, data: { passwordHash: await hashPassword(d.next) } });
  await db.session.deleteMany({ where: { userId: v.id, ...(keep ? { NOT: { tokenHash: sha256(keep) } } : {}) } });
  return ok(c);
});

// ─── Google / GitHub sign-in ───
// The state, PKCE verifier and return path ride in a short-lived httpOnly cookie scoped to these routes.
// SameSite=Lax still sends it on the provider's top-level redirect back to the callback.
const OAUTH_COOKIE = "cortex_oauth";
const OAUTH_PATH = "/api/auth/oauth";
type OAuthState = { p: Provider; s: string; v: string; n: string | null };

auth.get("/oauth/:provider/start", async (c) => {
  const p = c.req.param("provider");
  if (!isProvider(p)) throw new HttpError(404, "Not found.");
  await rateLimit(`oauth:${clientIp(c)}`, 30, 15 * 60_000, "Too many sign-in attempts. Try again in a few minutes.");
  const st: OAuthState = { p, s: randomToken(), v: randomToken(48), n: safePath(c.req.query("next")) };
  const url = authUrl(p, st.s, st.v);
  setCookie(c, OAUTH_COOKIE, Buffer.from(JSON.stringify(st)).toString("base64url"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "Lax", path: OAUTH_PATH, maxAge: 600,
  });
  return c.redirect(url);
});

/**
 * After an account gains a Google/GitHub login, borrow what the provider knows: the profile photo (copied into
 * our media store) and, for GitHub, the profile link. Only fills empty fields, never overwrites the user's own.
 * On later sign-ins (`photoOnly`) just the photo, so a link the user cleared stays cleared.
 */
async function fillFromProvider(userId: string, p: Provider, id: Identity, photoOnly = false) {
  const profile = await db.profile.findUnique({ where: { userId }, select: { avatarUrl: true, avatarChosenAt: true, githubUrl: true } });
  if (!profile) return;
  const githubUrl = !photoOnly && p === "github" && id.login && !profile.githubUrl ? `https://github.com/${id.login}` : undefined;
  // Only while the member has never set, changed or removed a photo themselves: their choice always wins.
  const avatarUrl = profile.avatarUrl || profile.avatarChosenAt ? undefined : (await importAvatar(userId, id.avatarUrl)) ?? undefined;
  if (githubUrl) await db.profile.update({ where: { userId }, data: { githubUrl } });
  // Conditional write: a photo the member picked while the download ran is never replaced.
  if (avatarUrl) await db.profile.updateMany({ where: { userId, avatarUrl: null, avatarChosenAt: null }, data: { avatarUrl } });
}

/** Finds or creates the user this provider identity belongs to, or returns an error code. */
async function resolveUser(p: Provider, id: Identity): Promise<{ userId: string } | { error: string }> {
  const linked = await db.oAuthAccount.findUnique({ where: { provider_providerAccountId: { provider: p, providerAccountId: id.id } } });
  if (linked) {
    // Accounts made before photos were imported, or whose first import failed, pick theirs up on a later sign-in.
    // After the response, so a slow or failing photo download never delays signing in.
    const task = () => fillFromProvider(linked.userId, p, id, true).catch(() => {});
    try { after(task); } catch { void task(); }
    return { userId: linked.userId };
  }
  // Only an address the provider has verified may claim or create an account.
  if (!id.email || !id.emailVerified) return { error: "unverified" };

  const existing = await db.user.findUnique({ where: { email: id.email } });
  if (existing) {
    if (await db.oAuthAccount.findUnique({ where: { userId_provider: { userId: existing.id, provider: p } } })) return { error: "taken" };
    await db.$transaction([
      db.oAuthAccount.create({ data: { userId: existing.id, provider: p, providerAccountId: id.id, email: id.email } }),
      // Nobody ever proved they own this email, so whoever registered it may not be the owner: drop their
      // password and sessions so a squatted account cannot keep access once the real owner signs in.
      ...(existing.emailVerifiedAt ? [] : [
        db.user.update({ where: { id: existing.id }, data: { emailVerifiedAt: new Date(), passwordHash: null, ...twoFactorOff } }),
        db.session.deleteMany({ where: { userId: existing.id } }),
        db.oAuthAccount.deleteMany({ where: { userId: existing.id, NOT: { provider: p } } }),
      ]),
    ]);
    await audit(existing.id, "auth.oauth_link", { type: "user", id: existing.id }, { provider: p, auto: true });
    await fillFromProvider(existing.id, p, id);
    return { userId: existing.id };
  }

  const name = (id.name?.trim() || id.email.split("@")[0]!).slice(0, 80);
  // A GitHub handle is already a username people know you by: start from it (the welcome step can change it).
  const slug = await newUsername(id.login ?? name);
  const user = await db.user.create({
    data: {
      email: id.email, passwordHash: null, emailVerifiedAt: new Date(),
      profile: { create: { slug, displayName: name } },
      oauthAccounts: { create: { provider: p, providerAccountId: id.id, email: id.email } },
    },
  });
  await grantRole(user.id, "user");
  await audit(user.id, "auth.register", { type: "user", id: user.id }, { provider: p });
  await fillFromProvider(user.id, p, id);
  return { userId: user.id };
}

auth.get("/oauth/:provider/callback", async (c) => {
  const v = viewerOf(c);
  const back = (code: string) => c.redirect(`${v ? "/dashboard/settings/connections" : "/login"}?oauth_error=${code}`);
  const raw = getCookie(c, OAUTH_COOKIE);
  deleteCookie(c, OAUTH_COOKIE, { path: OAUTH_PATH });
  let st: OAuthState | null = null;
  try { st = JSON.parse(Buffer.from(raw ?? "", "base64url").toString("utf8")) as OAuthState; } catch { /* missing or mangled */ }

  const p = c.req.param("provider");
  if (c.req.query("error")) return back("denied");
  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!st || !isProvider(p) || st.p !== p || !code || !state || !safeEqual(state, st.s)) return back("state");

  let id: Identity;
  try { id = await fetchIdentity(p, code, st.v); } catch { return back("failed"); }

  if (v) {
    // Already signed in: this is "Connect" from Settings. Only a verified account may attach logins, so a
    // squatter on an unverified address cannot plant one before the real owner arrives.
    if (!v.emailVerified) return back("unverified_account");
    // A new way to sign in is as strong as a password: a stolen session cookie alone must not be able to attach
    // the thief's own Google/GitHub account and keep access after the owner signs out.
    if (!(await sessionIsFresh(getCookie(c, SESSION_COOKIE)))) return back("reauth");
    const linked = await db.oAuthAccount.findUnique({ where: { provider_providerAccountId: { provider: p, providerAccountId: id.id } } });
    if (linked && linked.userId !== v.id) return back("taken");
    if (!linked) {
      if (await db.oAuthAccount.findUnique({ where: { userId_provider: { userId: v.id, provider: p } } })) return back("taken");
      await db.oAuthAccount.create({ data: { userId: v.id, provider: p, providerAccountId: id.id, email: id.email } });
      await audit(v.id, "auth.oauth_link", { type: "user", id: v.id }, { provider: p });
      await fillFromProvider(v.id, p, id);
    }
    return c.redirect(`/dashboard/settings/connections?oauth_linked=${p}`);
  }

  const r = await resolveUser(p, id);
  if ("error" in r) return back(r.error);
  const user = await db.user.findUniqueOrThrow({ where: { id: r.userId } });
  if (user.accountStatus !== "active") return back("suspended");
  return c.redirect(await finishSignIn(c, user, st.n ?? "/dashboard"));
});
