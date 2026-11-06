import { Hono } from "hono";
import { HttpError } from "@/lib/auth";
import { safeEqual } from "@/lib/crypto";
import { processOutbox } from "@/lib/email";
import { db } from "@/lib/db";
import { errorHandler, loadViewer, originGuard, ok, type Ctx, type Env } from "./core";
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
app.onError(errorHandler);
app.notFound((c) => c.json({ error: "Not found." }, 404));

app.get("/health", async (c) => {
  await db.$queryRaw`SELECT 1`;
  return c.json({ ok: true });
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
  const [sessions, tokens] = await Promise.all([
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.emailToken.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] } }),
  ]);
  return ok(c, { processed, cleaned: { sessions: sessions.count, emailTokens: tokens.count } });
};
app.get("/cron/email", runOutbox);
app.post("/cron/email", runOutbox);
