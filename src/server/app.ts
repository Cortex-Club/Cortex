import { Hono } from "hono";
import { HttpError } from "@/lib/auth";
import { safeEqual } from "@/lib/crypto";
import { processOutbox } from "@/lib/email";
import { db } from "@/lib/db";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { clearPublicCache } from "@/lib/public-cache";
import { submitRecentChanges } from "@/lib/indexnow";
import { after } from "next/server";
import { body, clientIp, errorHandler, loadViewer, originGuard, ok, type Ctx, type Env } from "./core";
import { auth } from "./routes/auth";
import { me } from "./routes/me";
import { membership } from "./routes/membership";
import { posts, comments, reports } from "./routes/posts";
import { resources, adminResources } from "./routes/resources";
import { roadmaps } from "./routes/roadmaps";
import { problems, adminProblems } from "./routes/problems";
import { teams, teamRequests, adminTeams } from "./routes/teams";
import { admin } from "./routes/admin";
import { adminEvents, events } from "./routes/events";
import { listMembers, getMember } from "./profiles";
import { oauthStub } from "./routes/oauth-stub";

export const app = new Hono<Env>().basePath("/api");

app.use("*", originGuard);
app.use("*", loadViewer);
// Public pages read through a shared cache (src/lib/public-cache.ts). Any successful write may change what they show,
// so clear it here, once, for every route, rather than in each handler. Skipped: writes that never change public
// content and happen often (article view pings, CSP reports, sign-in and password flows), which would otherwise keep
// emptying the cache.
const NO_CLEAR = /^\/api\/(csp-report|posts\/[^/]+\/view|auth\/(login|login\/2fa|logout|logout-others|forgot-password|reset-password|change-password|resend-verification))$/;
app.use("*", async (c, next) => {
  await next();
  if (["GET", "HEAD", "OPTIONS"].includes(c.req.method) || c.res.status >= 400 || NO_CLEAR.test(c.req.path)) return;
  clearPublicCache();
  // Ping search engines after the response, so it never slows or fails a write. Production only (and after() needs a
  // Next request scope, which tests calling app.request() do not have).
  if (process.env.VERCEL_ENV === "production") after(() => submitRecentChanges().catch((e) => console.error("IndexNow", e)));
});
app.onError(errorHandler);
app.notFound((c) => c.json({ error: "Not found." }, 404));

app.get("/health", async (c) => {
  await db.$queryRaw`SELECT 1`;
  return c.json({ ok: true });
});

// Browsers POST here when the Content-Security-Policy blocks something (src/proxy.ts, report-uri), so a broken
// script or an injection attempt shows up in the logs instead of failing silently.
const cspReport = z.object({
  "csp-report": z.object({ "document-uri": z.string().optional(), "violated-directive": z.string().optional(), "effective-directive": z.string().optional(), "blocked-uri": z.string().optional() }).passthrough(),
}).passthrough();
app.post("/csp-report", async (c) => {
  await rateLimit(`csp:${clientIp(c)}`, 20, 60_000);
  const r = (await body(c, cspReport))["csp-report"];
  // Pages like /reset-password carry tokens in the query, so log only origin + path, never query or fragment,
  // and strip control characters so a report cannot forge extra log lines.
  const s = (v?: string) => {
    let out = v ?? "-";
    try { const u = new URL(out); out = u.origin === "null" ? `${u.protocol}` : `${u.origin}${u.pathname}`; } catch { /* "inline", "eval", a bare scheme... */ }
    return out.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200);
  };
  console.warn(`[csp] ${s(r["effective-directive"] ?? r["violated-directive"])} blocked=${s(r["blocked-uri"])} page=${s(r["document-uri"])}`);
  return c.body(null, 204);
});

app.route("/auth", auth);
app.route("/test/oauth", oauthStub); // 404 unless the e2e OAuth stub is switched on (never in production)
app.route("/me", me);
app.route("/membership", membership);
app.route("/posts", posts);
app.route("/comments", comments);
app.route("/reports", reports);
app.route("/resources", resources);
app.route("/roadmaps", roadmaps);
app.route("/problems", problems);
app.route("/teams", teams);
app.route("/team-requests", teamRequests);
app.route("/events", events);

// Public directory. Contact details pass through serializeProfile(), so they are only ever present for
// approved members when the profile owner enabled them.
app.get("/members", async (c) => {
  const q = c.req.query();
  return c.json(await listMembers(c.get("viewer"), { q: q.q, division: q.division, branch: q.branch, year: q.year, skill: q.skill, interest: q.interest, scope: q.scope === "all" ? "all" : "members", page: Number(q.page) || 1 }));
});
app.get("/members/:slug", async (c) => {
  const m = await getMember(c.get("viewer"), c.req.param("slug"));
  if (!m) throw new HttpError(404, "Profile not found.");
  return c.json(m);
});

app.get("/divisions", async (c) => c.json({ items: await db.division.findMany({ orderBy: { sortOrder: "asc" } }) }));
app.get("/categories", async (c) => c.json({ items: await db.category.findMany({ orderBy: { sortOrder: "asc" } }) }));

// Administration — each route performs its own permission check.
app.route("/admin", admin);
app.route("/admin/resources", adminResources);
app.route("/admin/problems", adminProblems);
app.route("/admin/teams", adminTeams);
app.route("/admin/events", adminEvents);

// Daily maintenance: email retry worker plus housekeeping. Vercel Cron calls it with GET (see vercel.json);
// external schedulers may POST.
const runOutbox = async (c: Ctx) => {
  const secret = process.env.CRON_SECRET;
  const authHeader = c.req.header("authorization") ?? "";
  if (!secret || !safeEqual(authHeader, `Bearer ${secret}`)) throw new HttpError(401, "Unauthorized.");
  const processed = await processOutbox(100);
  // Expired sessions and spent/expired email links are otherwise only removed when someone presents them,
  // so the tables grow forever. A deleted link reads as "invalid or expired", exactly as before.
  const now = new Date();
  const ago = (days: number) => new Date(now.getTime() - days * 864e5);
  // Retention (README → "Data retention"): keep personal data only as long as it is useful.
  const [sessions, tokens, audits, registrations, emails] = await Promise.all([
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.emailToken.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] } }),
    db.auditLog.deleteMany({ where: { createdAt: { lt: ago(730) } } }), // 2 years
    // Attendee names, emails and answers, a year after the event ended (or started, when it has no end time).
    db.eventRegistration.deleteMany({ where: { event: { OR: [{ endsAt: { lt: ago(365) } }, { endsAt: null, startsAt: { lt: ago(365) } }] } } }),
    db.emailOutbox.deleteMany({ where: { createdAt: { lt: ago(90) }, status: { in: ["sent", "failed"] } } }), // 90 days
  ]);
  return ok(c, { processed, cleaned: { sessions: sessions.count, emailTokens: tokens.count, auditLogs: audits.count, eventRegistrations: registrations.count, emails: emails.count } });
};
app.get("/cron/email", runOutbox);
app.post("/cron/email", runOutbox);
