import { existsSync, readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_JOIN } from "@/lib/constants";
import { BASE, Client, PASSWORD, adminClient, db, joinAnswers, makeMember, registerVerified, serverUp, tokenFromEmail, uniq } from "./helpers";
import { totpAt } from "@/lib/totp";

// Integration tests run only against a local test server and isolated local database.
const baseHost = new URL(BASE).hostname;
if (!new Set(["localhost", "127.0.0.1", "::1"]).has(baseHost)) throw new Error("API tests may only target a local server; never point them at production.");
const up = await serverUp();
if (up) {
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  let databaseHost = "";
  try { databaseHost = new URL(databaseUrl).hostname; } catch { throw new Error("Running API tests requires a local DATABASE_URL."); }
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(databaseHost)) throw new Error("API tests refuse to run while DATABASE_URL points to a non-local database.");
}
const d = up ? describe : describe.skip;

d("CORTEX API", () => {
  let admin: Client;
  beforeAll(async () => {
    admin = await adminClient();
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  describe("visitors", () => {
    it("can read public content but not write", async () => {
      const v = new Client();
      expect((await v.get("/api/posts")).status).toBe(200);
      expect((await v.get("/api/resources")).status).toBe(200);
      expect((await v.get("/api/roadmaps")).status).toBe(200);
      expect((await v.get("/api/members")).status).toBe(200);
      expect((await v.post("/api/posts", { title: "Hello world", content: "x" })).status).toBe(401);
      expect((await v.get("/api/admin/stats")).status).toBe(401);
      expect((await v.get("/api/admin/audit")).status).toBe(401);
    });

    it("rejects cross-site mutations", async () => {
      const res = await fetch(`${BASE}/api/auth/logout`, { method: "POST", headers: { Origin: "https://evil.example" } });
      expect(res.status).toBe(403);
    });
  });

  describe("registration & email verification", () => {
    it("never hands out a reserved username at sign-up", async () => {
      const c = new Client();
      expect((await c.post("/api/auth/register", { name: "Admin", email: `reserved-${uniq()}@test.cortex`, password: PASSWORD })).status).toBe(200);
      const slug = (await c.get("/api/auth/me")).data.user.slug;
      expect(slug).not.toBe("admin");
      expect(slug).toMatch(/^admin-\d+$/);
    });

    it("registers, blocks privileges until verified, then verifies", async () => {
      const c = new Client();
      const email = `reg-${uniq()}@test.cortex`;
      expect((await c.post("/api/auth/register", { name: "Reg Test", email, password: "short" })).status).toBe(422);
      expect((await c.post("/api/auth/register", { name: "Reg Test", email, password: PASSWORD })).status).toBe(200);
      expect((await c.post("/api/auth/register", { name: "Reg Test", email, password: PASSWORD })).status).toBe(409);
      // unverified: normal registered-user privileges are withheld
      const q = await c.patch("/api/me/profile", { bio: "hello" });
      expect(q.status).toBe(403);
      const token = await tokenFromEmail(email, "verifyEmail");
      // the link alone does not verify: only the registrant's own session can (no account pre-hijacking)
      expect((await new Client().post("/api/auth/verify", { token })).status).toBe(401);
      expect((await c.post("/api/auth/verify", { token })).status).toBe(200);
      expect((await c.post("/api/auth/verify", { token })).status).toBe(400); // single use
      expect((await c.patch("/api/me/profile", { bio: "hello" })).status).toBe(200);
      const me = await c.get("/api/auth/me");
      expect(me.data.user.emailVerified).toBe(true);
      expect(me.data.user.permissions).toContain("discussion.participate");
      expect(me.data.user.permissions).not.toContain("blog.create");
    });

    it("logs in, out, and resets passwords without revealing accounts", async () => {
      const u = await registerVerified("Pw User");
      const c2 = new Client();
      expect((await c2.post("/api/auth/login", { email: u.email, password: "wrong-password-1" })).status).toBe(401);
      expect((await c2.post("/api/auth/login", { email: u.email, password: PASSWORD })).status).toBe(200);
      expect((await c2.get("/api/auth/me")).data.user.email).toBe(u.email);
      await c2.post("/api/auth/logout");
      expect((await c2.get("/api/auth/me")).data.user).toBeNull();

      const unknown = await c2.post("/api/auth/forgot-password", { email: `nobody-${uniq()}@test.cortex` });
      const known = await c2.post("/api/auth/forgot-password", { email: u.email });
      expect(unknown.status).toBe(200);
      expect(known.status).toBe(200);
      const token = await tokenFromEmail(u.email, "resetPassword");
      expect((await c2.post("/api/auth/reset-password", { token, password: "NewPassw0rd-123" })).status).toBe(200);
      expect((await u.c.get("/api/auth/me")).data.user).toBeNull(); // old sessions were revoked
      expect((await c2.post("/api/auth/login", { email: u.email, password: "NewPassw0rd-123" })).status).toBe(200);
    });

    it("lets a Google/GitHub-only account set a password, and never strands it without a way in", async () => {
      const u = await registerVerified("OAuth Only");
      // Shape the account the way the OAuth callback creates it: a provider login and no password.
      await db.user.update({ where: { id: u.id }, data: { passwordHash: null } });
      await db.oAuthAccount.create({ data: { userId: u.id, provider: "google", providerAccountId: `g-${uniq()}`, email: u.email } });

      expect((await new Client().post("/api/auth/login", { email: u.email, password: PASSWORD })).status).toBe(401);
      // The internal timing-only dummy password must never open a password-less account.
      expect((await new Client().post("/api/auth/login", { email: u.email, password: "not-a-real-password-0" })).status).toBe(401);
      expect((await u.c.del("/api/me/oauth/github")).status).toBe(404); // not connected
      expect((await u.c.del("/api/me/oauth/google")).status).toBe(409); // last way in
      // A session alone cannot add a password; the first one comes through the emailed link.
      expect((await u.c.post("/api/auth/change-password", { current: "x", next: "Fresh-passw0rd" })).status).toBe(422);
      expect((await u.c.post("/api/auth/forgot-password", { email: u.email })).status).toBe(200);
      const token = await tokenFromEmail(u.email, "resetPassword");
      expect((await u.c.post("/api/auth/reset-password", { token, password: "Fresh-passw0rd" })).status).toBe(200);
      const back = new Client();
      expect((await back.post("/api/auth/login", { email: u.email, password: "Fresh-passw0rd" })).status).toBe(200);
      expect((await back.del("/api/me/oauth/google")).status).toBe(200);
      expect(await db.oAuthAccount.count({ where: { userId: u.id } })).toBe(0);
      expect((await new Client().post("/api/auth/login", { email: u.email, password: "Fresh-passw0rd" })).status).toBe(200);
    });

    it("rejects OAuth callbacks without a matching state cookie", async () => {
      const res = await fetch(`${BASE}/api/auth/oauth/google/callback?code=abc&state=forged`, { redirect: "manual" });
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("/login?oauth_error=state");
      expect((await fetch(`${BASE}/api/auth/oauth/nope/start`, { redirect: "manual" })).status).toBe(404);
    });
  });

  describe("RBAC", () => {
    it("registered users cannot use member or admin features", async () => {
      const bob = await registerVerified("Bob Reg");
      expect((await bob.c.post("/api/posts", { title: "Not allowed", content: "x", status: "draft" })).status).toBe(403);
      expect((await bob.c.post("/api/teams", { name: "Nope team", description: "x".repeat(30) })).status).toBe(403);
      for (const p of ["/api/admin/stats", "/api/admin/users", "/api/admin/applications", "/api/admin/audit", "/api/admin/reports", "/api/admin/posts"]) {
        expect((await bob.c.get(p)).status, p).toBe(403);
      }
      expect((await bob.c.post("/api/admin/applications/x/decision", { decision: "approve" })).status).toBe(403);
      expect((await bob.c.post(`/api/admin/users/${bob.id}/roles`, { action: "grant", role: "admin" })).status).toBe(403);
    });

    it("members cannot use admin features either", async () => {
      const m = await makeMember(admin, "Mem Ber");
      expect((await m.c.get("/api/admin/stats")).status).toBe(403);
      expect((await m.c.post("/api/admin/resources", {})).status).toBe(403);
      expect((await m.c.post("/api/roadmaps", { title: "Mine", description: "A roadmap description", topic: "x", difficulty: "beginner", stages: [] })).status).toBe(403);
    });

    // Every admin route, read from the route files, so a route added later is checked without editing this test.
    // Sent with an empty body and placeholder ids: the access check must refuse before validation or lookups run.
    it("every admin API route and admin page refuses visitors, registered users and members", async () => {
      const routes: [string, string][] = [];
      const mounts: Record<string, [string, string]> = { admin: ["admin.ts", ""], adminResources: ["resources.ts", "/resources"], adminTeams: ["teams.ts", "/teams"], adminEvents: ["events.ts", "/events"] };
      for (const [router, [file, prefix]] of Object.entries(mounts)) {
        const src = readFileSync(`src/server/routes/${file}`, "utf8");
        for (const [, method, path] of src.matchAll(new RegExp(`^${router}\\.(get|post|put|patch|delete)\\("([^"]+)"`, "gm"))) {
          routes.push([method.toUpperCase(), `/api/admin${prefix}${path === "/" ? "" : path}`.replace(/:\w+/g, "x")]);
        }
      }
      expect(routes.length).toBeGreaterThan(60); // the parse found the routes, not nothing
      const pages = readdirSync("src/app/admin", { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(`src/app/admin/${e.name}/page.tsx`)).map((e) => `/admin/${e.name}`);
      pages.push("/admin");

      const visitor = new Client();
      const user = (await registerVerified("No Access")).c;
      const member = (await makeMember(admin, "Mem Only")).c;
      // Collected, so one run lists every route that lets someone through instead of stopping at the first.
      const leaks: string[] = [];
      for (const [method, path] of routes) {
        const label = `${method} ${path}`;
        // Signed out: 401, or 403 where a router checks the permission before sign-in. Never anything else.
        const anon = (await visitor.req(method, path, method === "GET" ? undefined : {})).status;
        if (anon !== 401 && anon !== 403) leaks.push(`visitor ${label} → ${anon}`);
        for (const [who, c] of [["user", user], ["member", member]] as const) {
          const s = (await c.req(method, path, method === "GET" ? undefined : {})).status;
          if (s !== 403) leaks.push(`${who} ${label} → ${s}`);
        }
      }
      // Pages stream (the root loading screen goes out first), so the status is 200 even when access is refused; the
      // refusal is in the body: a redirect to sign-in, or Next's 404. What must never be there is the admin shell,
      // the app shell around the admin sidebar. The admin's own copy of the page is the control: it has it.
      const shell = /class="app-shell admin-shell"/;
      const adminSees = await fetch(`${BASE}/admin`, { headers: { Cookie: admin.cookie } }).then((r) => r.text());
      expect(adminSees).toMatch(shell);
      for (const page of pages) {
        const anon = await fetch(`${BASE}${page}`, { redirect: "manual" });
        const body = await anon.text();
        const toLogin = (anon.status === 307 && /^\/login\?next=/.test(anon.headers.get("location") ?? "")) || /NEXT_REDIRECT;replace;\/login\?next=/.test(body);
        if (!toLogin || shell.test(body)) leaks.push(`visitor ${page} → ${anon.status}${toLogin ? "" : " no sign-in redirect"}${shell.test(body) ? " ADMIN SHELL SENT" : ""}`);
        for (const [who, c] of [["user", user], ["member", member]] as const) {
          const res = await fetch(`${BASE}${page}`, { headers: { Cookie: c.cookie }, redirect: "manual" });
          const t = await res.text();
          const refused = res.status === 404 || /NEXT_HTTP_ERROR_FALLBACK;404/.test(t);
          if (!refused || shell.test(t)) leaks.push(`${who} ${page} → ${res.status}${refused ? "" : " not refused"}${shell.test(t) ? " ADMIN SHELL SENT" : ""}`);
        }
      }
      expect(leaks).toEqual([]);
    }, 180_000);

    it("suspended accounts lose all privileges immediately", async () => {
      const m = await makeMember(admin, "Sus Pend");
      expect((await admin.get(`/api/admin/users?q=${encodeURIComponent(m.email)}`)).data.items.some((u: any) => u.id === m.id)).toBe(true);
      expect((await admin.get(`/api/admin/users?q=${encodeURIComponent(m.email)}&membership=approved&status=active`)).data.items.some((u: any) => u.id === m.id)).toBe(true);
      expect((await admin.get(`/api/admin/users?q=${encodeURIComponent(m.email)}&status=suspended`)).data.items).toHaveLength(0);
      expect((await admin.get(`/api/admin/users?q=${m.id}`)).data.items.map((u: any) => u.id)).toEqual([m.id]); // account ID search, same rule as the page
      expect((await m.c.post("/api/posts", { title: "Before suspension", content: "hello world", status: "draft" })).status).toBe(200);
      expect((await admin.post(`/api/admin/users/${m.id}/status`, { action: "suspend", reason: "test" })).status).toBe(200);
      expect((await m.c.post("/api/posts", { title: "After suspension", content: "hello world", status: "draft" })).status).toBe(401);
      const login = await new Client().post("/api/auth/login", { email: m.email, password: PASSWORD });
      expect(login.status).toBe(403);
    });
  });

  describe("public cache", () => {
    it("shows an admin edit on the cached homepage straight away", async () => {
      const row = await db.siteSetting.findUnique({ where: { key: "contact" } });
      const original = { email: "", location: "", instagram: "", linkedin: "", github: "", x: "", ...(row ? JSON.parse(row.value) : {}) };
      const home = async () => (await fetch(`${BASE}/`)).text(); // no cookie: the anonymous, cached render
      await home(); // make sure the cache is filled first
      const mark = `Cache check ${uniq()}`;
      const direct = `Direct write ${uniq()}`;
      try {
        expect((await admin.put("/api/admin/site/contact", { ...original, location: mark })).status).toBe(200);
        expect(await home()).toContain(mark);
        // A write that skips the API is not seen until the entry expires, which shows the page really is cached.
        await db.siteSetting.update({ where: { key: "contact" }, data: { value: JSON.stringify({ ...original, location: direct }) } });
        expect(await home()).not.toContain(direct);
      } finally {
        expect((await admin.put("/api/admin/site/contact", original)).status).toBe(200);
      }
      expect(await home()).not.toContain(mark);
    });
  });

  describe("membership workflow", () => {
    it("keeps membership applications closed until the admin opens them", async () => {
      const closed = await admin.put("/api/admin/site/join", { ...DEFAULT_JOIN, applicationsOpen: false });
      expect(closed.status).toBe(200);
      const u = await registerVerified("Admissions Closed");
      try {
        const result = await u.c.post("/api/membership", { fullName: "Admissions Closed", branch: "CSE", academicYear: "3rd year", interests: ["ai"], motivation: "I would like to join the community and take part in an audition." });
        expect(result.status).toBe(409);
        expect(await db.membershipApplication.count({ where: { userId: u.id } })).toBe(0);
      } finally {
        const opened = await admin.put("/api/admin/site/join", { ...DEFAULT_JOIN, applicationsOpen: true });
        expect(opened.status).toBe(200);
      }
    });

    it("closes the form by itself after its closing date, even when another page saves the join text", async () => {
      const u = await registerVerified("Too Late");
      const form = { fullName: "Too Late", branch: "CSE", academicYear: "2nd year", interests: ["ai"], motivation: "I would like to join the community and take part in an audition." };
      try {
        expect((await admin.put("/api/admin/site/join", { ...DEFAULT_JOIN, applicationsOpen: true, closesAt: new Date(Date.now() - 60_000).toISOString() })).status).toBe(200);
        expect((await u.c.post("/api/membership", form)).status).toBe(409);
        const { closesAt: _c, ...noDate } = DEFAULT_JOIN; // the Website page's form, which has no closing date
        void _c;
        expect((await admin.put("/api/admin/site/join", { ...noDate, applicationsOpen: true })).status).toBe(200);
        expect((await u.c.post("/api/membership", form)).status).toBe(409); // the stored date still applies
      } finally {
        expect((await admin.put("/api/admin/site/join", { ...DEFAULT_JOIN, applicationsOpen: true, closesAt: null })).status).toBe(200);
      }
    });

    it("copies questions hidden, reorders one form at a time and exports applications as CSV", async () => {
      const key = `q${Date.now().toString(36)}`;
      const q = { label: "Favourite paper", type: "text", required: false, active: true, sortOrder: 999 };
      expect((await admin.post("/api/admin/application-fields", { ...q, key, form: "join" })).status).toBe(200);
      expect((await admin.post("/api/admin/application-fields", { ...q, key: `${key}w`, form: "welcome" })).status).toBe(200);
      try {
        const orig = await db.applicationField.findUniqueOrThrow({ where: { key } });
        const welcome = await db.applicationField.findUniqueOrThrow({ where: { key: `${key}w` } });
        const m = await makeMember(admin, "Not Admin");
        expect((await m.c.post(`/api/admin/application-fields/${orig.id}/copy`, {})).status).toBe(403);
        expect((await admin.post(`/api/admin/application-fields/${orig.id}/copy`, {})).status).toBe(200);
        const copy = await db.applicationField.findUniqueOrThrow({ where: { key: `${key}_copy` } });
        expect(copy).toMatchObject({ active: false, form: "join", label: "Favourite paper (copy)" });

        expect((await admin.post("/api/admin/application-fields/reorder", { ids: [copy.id, orig.id] })).status).toBe(200);
        expect((await db.applicationField.findUniqueOrThrow({ where: { id: copy.id } })).sortOrder).toBeLessThan((await db.applicationField.findUniqueOrThrow({ where: { id: orig.id } })).sortOrder);
        expect((await admin.post("/api/admin/application-fields/reorder", { ids: [orig.id, welcome.id] })).status).toBe(422); // two forms
        expect((await m.c.post("/api/admin/application-fields/reorder", { ids: [orig.id, copy.id] })).status).toBe(403);

        const csv = await fetch(`${BASE}/api/admin/applications.csv?status=pending`, { headers: { Cookie: admin.cookie } });
        expect(csv.status).toBe(200);
        expect(csv.headers.get("content-type")).toMatch(/text\/csv/);
        expect((await csv.text()).split("\r\n")[0]).toContain('"Favourite paper"');
        expect((await fetch(`${BASE}/api/admin/applications.csv`, { headers: { Cookie: m.c.cookie } })).status).toBe(403);
      } finally {
        await db.applicationField.deleteMany({ where: { key: { startsWith: key } } });
      }
    });

    it("keeps membership status separate and records decisions + audit", async () => {
      const u = await registerVerified("Apply Er");
      expect((await u.c.get("/api/membership")).data.status).toBe("none");
      const bad = await u.c.post("/api/membership", { fullName: "A", branch: "", academicYear: "", interests: [], motivation: "short" });
      expect(bad.status).toBe(422);
      const apply = await u.c.post("/api/membership", { fullName: "Apply Er", branch: "IT", academicYear: "3rd year", interests: ["rl"], skills: [], motivation: "I would like to contribute to the society and learn from others here.", answers: await joinAnswers() });
      expect(apply.status).toBe(200);
      expect((await u.c.get("/api/membership")).data.status).toBe("pending");
      expect((await u.c.post("/api/membership", { fullName: "Apply Er", branch: "IT", academicYear: "3rd year", interests: ["rl"], motivation: "x".repeat(40) })).status).toBe(409);
      expect((await u.c.post("/api/posts", { title: "Pending can't write", content: "x", status: "draft" })).status).toBe(403);

      const app = await db.membershipApplication.findFirstOrThrow({ where: { userId: u.id } });
      const list = await admin.get("/api/admin/applications?status=pending");
      expect(list.data.items.some((a: any) => a.id === app.id)).toBe(true);
      expect((await admin.post(`/api/admin/applications/${app.id}/decision`, { decision: "approve", note: "welcome" })).status).toBe(200);
      expect((await admin.post(`/api/admin/applications/${app.id}/decision`, { decision: "reject" })).status).toBe(409); // already decided
      expect((await u.c.get("/api/membership")).data.status).toBe("approved");
      expect((await u.c.post("/api/posts", { title: "Now a member", content: "hello there", status: "draft" })).status).toBe(200);
      const audit = await db.auditLog.findFirst({ where: { action: "membership.approve", targetId: app.id } });
      expect(audit).toBeTruthy();
      const mail = await db.emailOutbox.findFirst({ where: { toEmail: u.email, template: "applicationDecision" } });
      expect(mail?.subject).toMatch(/Welcome to CORTEX/);
    });

    it("files one application when the form is submitted twice at once", async () => {
      const u = await registerVerified("Double Submit");
      const form = { fullName: "Double Submit", branch: "IT", academicYear: "2nd year", interests: ["rl"], skills: [], motivation: "I would like to contribute to the society and learn from others here.", answers: await joinAnswers() };
      const statuses = (await Promise.all([1, 2, 3].map(() => u.c.post("/api/membership", form)))).map((r) => r.status).sort();
      expect(statuses.filter((s) => s === 200)).toHaveLength(1);
      expect(await db.membershipApplication.count({ where: { userId: u.id } })).toBe(1);
      // Still encrypted at rest when saved inside the transaction.
      const raw = await db.$queryRaw<{ motivation: string }[]>`SELECT "motivation" FROM "MembershipApplication" WHERE "userId" = ${u.id}`;
      expect(raw[0]!.motivation.startsWith("enc:v1:")).toBe(true);
    });

    it("rejection leaves the user without member permissions", async () => {
      const u = await registerVerified("Rej Ected");
      await u.c.post("/api/membership", { fullName: "Rej Ected", branch: "ECE", academicYear: "1st year", interests: ["x"], motivation: "I would like to join because I enjoy machine learning.", answers: await joinAnswers() });
      const app = await db.membershipApplication.findFirstOrThrow({ where: { userId: u.id } });
      await admin.post(`/api/admin/applications/${app.id}/decision`, { decision: "reject", note: "Try again next term" });
      expect((await u.c.get("/api/membership")).data.status).toBe("rejected");
      expect((await u.c.post("/api/posts", { title: "No access here", content: "x", status: "draft" })).status).toBe(403);
    });
  });

  describe("contact privacy", () => {
    it("never exposes contact details except to members, when the owner opted in, per field", async () => {
      const owner = await makeMember(admin, "Priv Owner");
      const member = await makeMember(admin, "Priv Member");
      const reg = await registerVerified("Priv Regular");
      await owner.c.patch("/api/me/profile", { contactEmail: "owner-private@example.com", contactPhone: "+91 99999 11111", showEmail: true, showPhone: false });

      const fetchAs = async (c: Client) => (await c.get(`/api/members/${owner.slug}`)).data.profile;
      const asVisitor = await fetchAs(new Client());
      const asRegistered = await fetchAs(reg.c);
      const asMember = await fetchAs(member.c);
      const asOwner = await fetchAs(owner.c);

      expect(asVisitor.contact).toBeUndefined();
      expect(asRegistered.contact).toBeUndefined();
      expect(asMember.contact).toEqual({ email: "owner-private@example.com" }); // phone not enabled
      expect(asOwner.contact).toEqual({ email: "owner-private@example.com", phone: "+91 99999 11111" });
      // raw leak checks across every public surface
      for (const c of [new Client(), reg.c]) {
        const dir = JSON.stringify((await c.get("/api/members?scope=all")).data);
        const one = JSON.stringify((await c.get(`/api/members/${owner.slug}`)).data);
        for (const s of [dir, one]) {
          expect(s).not.toContain("owner-private@example.com");
          expect(s).not.toContain("99999");
          expect(s).not.toContain(owner.email); // login email never exposed
        }
      }
      const dirMember = JSON.stringify((await member.c.get("/api/members")).data);
      expect(dirMember).toContain("owner-private@example.com");
      expect(dirMember).not.toContain("99999");
      // owner flips it off → disappears for members
      await owner.c.patch("/api/me/profile", { showEmail: false });
      expect((await fetchAs(member.c)).contact).toBeUndefined();
    });

    it("hides non-public profiles from the directory", async () => {
      const m = await makeMember(admin, "Hidden Person");
      await m.c.patch("/api/me/profile", { isPublic: false });
      expect((await new Client().get(`/api/members/${m.slug}`)).status).toBe(404);
      expect(JSON.stringify((await new Client().get("/api/members")).data)).not.toContain("Hidden Person");
    });
  });

  describe("profile interests", () => {
    it("lets users save only their own interests and ignores legacy directory filters", async () => {
      const alice = await registerVerified("Interest Alice");
      const bob = await registerVerified("Interest Bob");
      const visitor = new Client();

      expect((await visitor.patch("/api/me/profile", { interests: ["AI"] })).status).toBe(401);
      expect((await alice.c.patch("/api/me/profile", { interests: ["AI", "Unapproved topic"] })).status).toBe(422);
      expect((await alice.c.patch("/api/me/profile", { interests: ["AI", "DSA", "AI"] })).status).toBe(200);
      expect((await bob.c.patch("/api/me/profile", { interests: ["Backend"] })).status).toBe(200);

      const aliceProfile = (await alice.c.get(`/api/members/${alice.slug}`)).data.profile;
      expect(aliceProfile.interests).toEqual(["AI", "DSA"]);
      expect(aliceProfile.contact).toBeUndefined();
      const directory = await visitor.get("/api/members");
      const withLegacyFilters = await visitor.get("/api/members?scope=all&interest=AI&skill=Backend");
      expect(withLegacyFilters.data.items.map((profile: any) => profile.slug)).toEqual(directory.data.items.map((profile: any) => profile.slug));
      expect(JSON.stringify(directory.data)).not.toContain(alice.email);
      expect(JSON.stringify(directory.data)).not.toContain(bob.email);

      // The API has no target-user parameter; Bob's update is always bound to Bob's session.
      const unchangedAlice = (await alice.c.get(`/api/members/${alice.slug}`)).data.profile;
      expect(unchangedAlice.interests).toEqual(["AI", "DSA"]);
    });

    it("preserves existing saved values until their owner removes them", async () => {
      const owner = await registerVerified("Interest Legacy");
      await db.profile.update({ where: { userId: owner.id }, data: { interests: JSON.stringify(["NLP"]) } });
      expect((await owner.c.patch("/api/me/profile", { interests: ["NLP", "AI"] })).status).toBe(200);
      expect((await owner.c.get(`/api/members/${owner.slug}`)).data.profile.interests).toEqual(["NLP", "AI"]);
      expect((await owner.c.patch("/api/me/profile", { interests: ["AI"] })).status).toBe(200);
      expect((await owner.c.get(`/api/members/${owner.slug}`)).data.profile.interests).toEqual(["AI"]);
    });
  });

  describe("team position assignments", () => {
    it("lets admins assign a public account to a position and uses the account's profile name", async () => {
      const member = await registerVerified("Team Profile");
      const linked = await member.c.patch("/api/me/profile", { interests: ["AI", "Backend"], githubUrl: "https://github.com/team-profile", xUrl: "https://x.com/team-profile" });
      expect(linked.status).toBe(200);
      expect((await member.c.post("/api/admin/leadership", { group: "member", title: "Research Lead", profileSlug: member.slug, visible: true, sortOrder: 2 })).status).toBe(403);

      const created = await admin.post("/api/admin/leadership", { group: "member", title: "Research Lead", profileSlug: member.slug, visible: true, sortOrder: 2 });
      expect(created.status).toBe(200);
      let row = await db.leadershipEntry.findUniqueOrThrow({ where: { id: created.data.id } });
      expect(row).toMatchObject({ name: "Team Profile", title: "Research Lead", profileSlug: member.slug, visible: true });
      expect((await admin.put(`/api/admin/leadership/${row.id}`, { group: "leadership", name: "Ignored Name", title: "Faculty Coordinator", profileSlug: member.slug, visible: true, sortOrder: 0 })).status).toBe(200);
      row = await db.leadershipEntry.findUniqueOrThrow({ where: { id: row.id } });
      expect(row).toMatchObject({ name: "Team Profile", title: "Faculty Coordinator", profileSlug: member.slug });

      const privateProfile = await registerVerified("Private Team Profile");
      await privateProfile.c.patch("/api/me/profile", { isPublic: false });
      expect((await admin.post("/api/admin/leadership", { group: "member", title: "Unavailable", profileSlug: privateProfile.slug, visible: true, sortOrder: 3 })).status).toBe(422);
      await admin.del(`/api/admin/leadership/${row.id}`);
    });

    it("sends an admin email to one person or a group, and only admins can", async () => {
      const member = await makeMember(admin, "Mail Member");
      const subject = `Room change ${uniq()}`;
      const mail = { audience: "one", to: member.email.toUpperCase(), subject, body: "We meet in Lab 2 this week." };
      expect((await member.c.post("/api/admin/emails/send", mail)).status).toBe(403);
      expect((await admin.post("/api/admin/emails/send", { ...mail, to: `nobody-${uniq()}@test.cortex` })).status).toBe(422);
      const one = await admin.post("/api/admin/emails/send", mail);
      expect(one.status).toBe(200);
      expect(one.data.count).toBe(1);
      expect(await db.emailOutbox.count({ where: { toEmail: member.email, template: "message", subject } })).toBe(1);

      // Several people at once; one unknown address stops the whole send.
      const second = await makeMember(admin, "Mail Second");
      expect((await admin.post("/api/admin/emails/send", { ...mail, to: [member.email, `nobody-${uniq()}@test.cortex`] })).status).toBe(422);
      const two = await admin.post("/api/admin/emails/send", { ...mail, subject: `${subject} (two)`, to: [member.email, second.email.toUpperCase(), member.email] });
      expect(two.status).toBe(200);
      expect(two.data.count).toBe(2);
      // The log can show the admin's own words again (plain text keeps paragraphs and real characters).
      const sent = await db.emailOutbox.findFirstOrThrow({ where: { toEmail: member.email, subject } });
      expect(sent.text).toContain("We meet in Lab 2 this week.");

      // Live count uses the same rules as the send; a group that needs a choice says so.
      const count = await admin.post("/api/admin/emails/count", { audience: "one", to: [member.email, second.email] });
      expect(count.status).toBe(200);
      expect(count.data.count).toBe(2);
      expect((await member.c.post("/api/admin/emails/count", { audience: "members" })).status).toBe(403);
      expect((await admin.post("/api/admin/emails/count", { audience: "event" })).status).toBe(422);

      // A test copy goes only to the admin sending it, marked [Test], with no confirm box.
      const me = process.env.SEED_ADMIN_EMAIL ?? "admin@cortex.local";
      const test = await admin.post("/api/admin/emails/send", { audience: "members", subject: `${subject} (try)`, body: mail.body, test: true });
      expect(test.status).toBe(200);
      expect(test.data.count).toBe(1);
      expect((await db.emailOutbox.findMany({ where: { subject: `[Test] ${subject} (try)` }, select: { toEmail: true } })).map((r) => r.toEmail)).toEqual([me]);

      // A group needs the confirm box, and skips people who turned announcements off.
      const group = { ...mail, audience: "members", subject: `${subject} (all)` };
      expect((await admin.post("/api/admin/emails/send", group)).status).toBe(422);
      const quiet = await makeMember(admin, "Quiet Member");
      await quiet.c.patch("/api/me/settings", { discussions: true, teams: true, announcements: false, moderation: true });
      const all = await admin.post("/api/admin/emails/send", { ...group, confirm: true });
      if (all.status === 422) expect(all.data.error).toMatch(/left/); // this database already used today's limit
      else {
        expect(all.status).toBe(200);
        const to = (await db.emailOutbox.findMany({ where: { subject: group.subject }, select: { toEmail: true } })).map((r) => r.toEmail);
        expect(to).toContain(member.email);
        expect(to).not.toContain(quiet.email);
      }
    });

    it("shows a notice for the time chosen, and hides it from anyone who closed it", async () => {
      const title = `Timed notice ${uniq()}`;
      const created = await admin.post("/api/admin/announcements", { title, body: "Room change for this week.", pinned: true, published: true, showFor: "24" });
      expect(created.status).toBe(200);
      const id = created.data.id as string;
      const endsAt = async () => (await db.announcement.findUniqueOrThrow({ where: { id } })).endsAt;
      const in24h = (await endsAt())!.getTime() - Date.now();
      expect(in24h).toBeGreaterThan(23.9 * 3_600_000);
      expect(in24h).toBeLessThanOrEqual(24 * 3_600_000);
      const home = (cookie = "") => fetch(`${BASE}/`, { headers: { Cookie: cookie } }).then((r) => r.text());
      expect(await home()).toContain(title);
      expect(await home(`cortex-notice-closed=${id}`)).not.toContain(title); // closed by this visitor

      // Editing with "keep" leaves the end time; "0" means until removed.
      const before = await endsAt();
      expect((await admin.put(`/api/admin/announcements/${id}`, { title, body: "Room change for this week.", pinned: true, published: true, showFor: "keep" })).status).toBe(200);
      expect(await endsAt()).toEqual(before);
      expect((await admin.put(`/api/admin/announcements/${id}`, { title, body: "Room change for this week.", pinned: true, published: true, showFor: "0" })).status).toBe(200);
      expect(await endsAt()).toBeNull();

      // Once the time is up it is gone from the site.
      await db.announcement.update({ where: { id }, data: { endsAt: new Date(Date.now() - 1000) } });
      expect(await home()).not.toContain(title);
      await admin.del(`/api/admin/announcements/${id}`);
    });

    it("keeps a linked team card in step with the profile, never falling back to the entry's old links", async () => {
      const member = await registerVerified("Linked Card");
      const year = new Date().getFullYear() + 4;
      const stale = `https://www.linkedin.com/in/stale-${uniq()}`;
      const fresh = `https://www.linkedin.com/in/fresh-${uniq()}`;
      const created = await admin.post("/api/admin/leadership", { group: "leadership", title: `Card Seat ${uniq()}`, name: "Old Name", linkedinUrl: stale, profileSlug: member.slug, visible: true, sortOrder: 0, year });
      expect(created.status).toBe(200);
      const page = () => fetch(`${BASE}/team?year=${year}`).then((r) => r.text());

      expect((await member.c.patch("/api/me/profile", { linkedinUrl: fresh })).status).toBe(200);
      let html = await page();
      expect(html).toContain(fresh);
      expect(html).not.toContain(stale);

      // Removing the link from the profile removes it from the card too.
      expect((await member.c.patch("/api/me/profile", { linkedinUrl: null })).status).toBe(200);
      html = await page();
      expect(html).not.toContain(fresh);
      expect(html).not.toContain(stale);
      await admin.del(`/api/admin/leadership/${created.data.id}`);
    });

    it("files entries under a team year: a future team is on /team as upcoming, but not on the homepage or profile tags", async () => {
      const now = new Date().getFullYear();
      const future = now + 3;
      const member = await registerVerified("Future Lead");
      const title = `Future Chair ${uniq()}`;
      const created = await admin.post("/api/admin/leadership", { group: "leadership", title, profileSlug: member.slug, visible: true, sortOrder: 0, year: future });
      expect(created.status).toBe(200);
      expect((await db.leadershipEntry.findUniqueOrThrow({ where: { id: created.data.id } })).year).toBe(future);

      const teamPage = await fetch(`${BASE}/team?year=${future}`).then((r) => r.text());
      expect(teamPage).toContain(title);
      expect(teamPage).toContain(`${future} · Upcoming`);
      expect(await fetch(`${BASE}/`).then((r) => r.text())).not.toContain(title);
      expect((await member.c.get(`/api/members/${member.slug}`)).data.profile.titles).not.toContain(title);

      // No year given: the entry joins this year's team.
      const plain = await admin.post("/api/admin/leadership", { group: "member", name: "Plain Entry", title: `Plain Seat ${uniq()}`, visible: false, sortOrder: 0 });
      expect(plain.status).toBe(200);
      expect((await db.leadershipEntry.findUniqueOrThrow({ where: { id: plain.data.id } })).year).toBe(now);
      expect((await admin.post("/api/admin/leadership", { group: "member", name: "Bad Year", title: "Seat", year: 1999 })).status).toBe(422);

      await db.leadershipEntry.deleteMany({ where: { id: { in: [created.data.id, plain.data.id] } } });
    });
  });

  describe("blog, discussion & moderation", () => {
    it("never brings back a comment its author deleted", async () => {
      const author = await makeMember(admin, "Restore Author");
      const commenter = await registerVerified("Restore Commenter");
      const post = await author.c.post("/api/posts", { title: "A post about restoring", content: "hello there", status: "published" });
      const q = await commenter.c.post(`/api/posts/${post.data.id}/comments`, { body: "Something I will delete myself" });
      expect(q.status).toBe(200);
      const cid = (await db.comment.findFirstOrThrow({ where: { postId: post.data.id, authorId: commenter.id } })).id;
      expect((await commenter.c.del(`/api/comments/${cid}`)).status).toBe(200);
      expect((await admin.post(`/api/admin/comments/${cid}/moderate`, { action: "hide" })).status).toBe(409);
      expect((await admin.post(`/api/admin/comments/${cid}/moderate`, { action: "restore" })).status).toBe(409);
      expect((await db.comment.findUniqueOrThrow({ where: { id: cid } })).status).toBe("removed");
    });

    it("runs the full authoring and Q&A lifecycle with emails, votes and moderation", async () => {
      const author = await makeMember(admin, "Blog Author");
      const asker = await registerVerified("Quest Ioner");
      const cats = (await new Client().get("/api/categories")).data.items;

      // draft → invisible → publish
      const created = await author.c.post("/api/posts", { title: "Understanding gradient descent", content: "## Intro\nSome **markdown** with <script>alert(1)</script>", tags: ["optimisation", "basics"], categoryId: cats[1].id, status: "draft", references: [{ title: "Ref", url: "https://example.com/a" }] });
      expect(created.status).toBe(200);
      const { id, slug } = created.data;
      expect((await new Client().get(`/api/posts/${slug}`)).status).toBe(404);
      // Covers must be uploaded: an outside image would let its host log every reader.
      expect((await author.c.post("/api/posts", { title: "Outside cover image", content: "x", coverUrl: "https://example.com/c.png", status: "draft" })).status).toBe(422);
      expect((await author.c.patch(`/api/posts/${id}`, { title: "Understanding gradient descent", content: "x", coverUrl: "https://example.com/c.png", status: "draft" })).status).toBe(422);
      // "Restore" only undoes a moderator's removal: it never publishes someone's draft.
      expect((await admin.post(`/api/admin/posts/${id}/moderate`, { action: "restore" })).status).toBe(409);
      expect((await admin.post(`/api/admin/posts/${id}/moderate`, { action: "remove", reason: "x" })).status).toBe(409); // nor remove-then-restore
      expect((await new Client().get(`/api/posts/${slug}`)).status).toBe(404);
      expect((await author.c.get(`/api/posts/${slug}`)).status).toBe(200);
      expect((await author.c.patch(`/api/posts/${id}`, { title: "Understanding gradient descent", content: "Updated body text here", categoryId: cats[1].id, status: "published", tags: ["basics"], references: [] })).status).toBe(200);
      expect((await new Client().get(`/api/posts/${slug}`)).data.post.title).toMatch(/gradient/);
      const revs = await db.postRevision.count({ where: { postId: id } });
      expect(revs).toBeGreaterThanOrEqual(2);
      // other users cannot edit
      expect((await asker.c.patch(`/api/posts/${id}`, { title: "Hijacked title", content: "x", status: "published" })).status).toBe(403);
      const other = await makeMember(admin, "Other Member");
      expect((await other.c.patch(`/api/posts/${id}`, { title: "Hijacked title", content: "x", status: "published" })).status).toBe(404);

      // topic and tag browsing
      expect((await new Client().get("/api/posts?tag=basics")).data.items.some((p: any) => p.id === id)).toBe(true);
      expect((await new Client().get(`/api/posts?category=${cats[1].slug}`)).data.items.some((p: any) => p.id === id)).toBe(true);

      // discussion: visitors read, cannot write
      expect((await new Client().get(`/api/posts/${id}/comments`)).status).toBe(200);
      expect((await new Client().post(`/api/posts/${id}/comments`, { body: "anonymous question" })).status).toBe(401);
      const q = await asker.c.post(`/api/posts/${id}/comments`, { body: "Why does the learning rate matter so much here?" });
      expect(q.status).toBe(200);
      expect((await asker.c.post(`/api/posts/${id}/comments`, { body: "Why does the learning rate matter so much here?" })).status).toBe(409); // duplicate
      const ans = await author.c.post(`/api/posts/${id}/comments`, { body: "Because it scales every update step.", parentId: q.data.id });
      expect(ans.status).toBe(200);
      const follow = await asker.c.post(`/api/posts/${id}/comments`, { body: "And what about momentum then?", parentId: ans.data.id });
      expect(follow.status).toBe(200);

      const tree = (await new Client().get(`/api/posts/${id}/comments`)).data.nodes;
      expect(tree).toHaveLength(1);
      expect(tree[0].kind).toBe("question");
      expect(tree[0].replies[0].kind).toBe("answer");
      expect(tree[0].replies[0].replies[0].kind).toBe("followup");

      // votes: toggle, no self-vote, auth required
      expect((await new Client().post(`/api/comments/${q.data.id}/vote`)).status).toBe(401);
      expect((await asker.c.post(`/api/comments/${q.data.id}/vote`)).status).toBe(403);
      const v1 = await author.c.post(`/api/comments/${q.data.id}/vote`);
      expect(v1.data).toMatchObject({ voted: true, votes: 1 });
      expect((await author.c.post(`/api/comments/${q.data.id}/vote`)).data).toMatchObject({ voted: false, votes: 0 });

      // emails: author notified of the question, asker of the answer, author of the follow-up
      await new Promise((r) => setTimeout(r, 600));
      expect(await db.emailOutbox.count({ where: { toEmail: author.email, template: "newQuestion" } })).toBe(1);
      expect(await db.emailOutbox.count({ where: { toEmail: asker.email, template: "newReply" } })).toBe(1);
      expect(await db.emailOutbox.count({ where: { toEmail: author.email, template: "newReply" } })).toBe(1);

      // preferences are respected
      await author.c.patch("/api/me/settings", { discussions: false, teams: true, announcements: true, moderation: true });
      await asker.c.post(`/api/posts/${id}/comments`, { body: "A second, different question for you." });
      await new Promise((r) => setTimeout(r, 500));
      expect(await db.emailOutbox.count({ where: { toEmail: author.email, template: "newQuestion" } })).toBe(1);

      // reporting & moderation
      expect((await new Client().post("/api/reports", { targetType: "comment", targetId: q.data.id, reason: "spam" })).status).toBe(401);
      expect((await other.c.post("/api/reports", { targetType: "comment", targetId: q.data.id, reason: "spam" })).status).toBe(200);
      expect((await other.c.post("/api/reports", { targetType: "comment", targetId: q.data.id, reason: "spam" })).status).toBe(200); // idempotent
      const reports = (await admin.get("/api/admin/reports")).data.items;
      const rep = reports.find((r: any) => r.targetId === q.data.id);
      expect(rep).toBeTruthy();
      expect((await other.c.get("/api/admin/reports")).status).toBe(403);
      expect((await admin.post(`/api/admin/reports/${rep.id}/resolve`, { action: "hide", note: "off-topic" })).status).toBe(200);
      expect((await admin.get("/api/admin/reports?status=actioned")).data.items.some((r: any) => r.id === rep.id)).toBe(true);
      const hidden = (await new Client().get(`/api/posts/${id}/comments`)).data.nodes.find((n: any) => n.id === q.data.id);
      expect(hidden.body).toBe("");
      expect(hidden.status).toBe("hidden");

      // admin removes the post; author is told why
      expect((await admin.post(`/api/admin/posts/${id}/moderate`, { action: "remove" })).status).toBe(422); // reason required
      expect((await admin.post(`/api/admin/posts/${id}/moderate`, { action: "remove", reason: "Violates guidelines" })).status).toBe(200);
      expect((await new Client().get(`/api/posts/${slug}`)).status).toBe(404);
      expect((await author.c.patch(`/api/posts/${id}`, { title: "Understanding gradient descent", content: "edit", status: "published" })).status).toBe(403);
      expect(await db.auditLog.count({ where: { action: "post.remove", targetId: id } })).toBe(1);
      expect((await admin.post(`/api/admin/posts/${id}/moderate`, { action: "restore" })).status).toBe(200);
      expect((await new Client().get(`/api/posts/${slug}`)).status).toBe(200);
    });
  });

  describe("Research Radar", () => {
    it("is curated by admins, bookmarked per user", async () => {
      const u = await registerVerified("Book Marker");
      const bad = await u.c.post("/api/admin/resources", { title: "x" });
      expect(bad.status).toBe(403);
      const r = await admin.post("/api/admin/resources", { title: `Test paper ${uniq()}`, publisher: "Test Lab", url: "https://example.com/paper", summary: "A short original summary of the paper for testing.", topic: "Testing", tags: ["t1"], difficulty: "beginner", status: "published" });
      expect(r.status).toBe(200);
      const list = await new Client().get("/api/resources?topic=Testing&difficulty=beginner");
      expect(list.data.items.some((x: any) => x.id === r.data.id)).toBe(true);
      expect((await new Client().post(`/api/resources/${r.data.id}/bookmark`)).status).toBe(401);
      expect((await u.c.post(`/api/resources/${r.data.id}/bookmark`)).data.saved).toBe(true);
      expect((await u.c.get("/api/resources?topic=Testing")).data.items.find((x: any) => x.id === r.data.id).saved).toBe(true);
      expect((await new Client().get("/api/resources?topic=Testing")).data.items.find((x: any) => x.id === r.data.id).saved).toBe(false);
      expect((await u.c.post(`/api/resources/${r.data.id}/bookmark`)).data.saved).toBe(false);
      await admin.put(`/api/admin/resources/${r.data.id}`, { title: "Test paper", publisher: "Test Lab", url: "https://example.com/paper", summary: "A short original summary of the paper for testing.", topic: "Testing", tags: [], difficulty: "beginner", status: "archived" });
      expect((await new Client().get("/api/resources?topic=Testing")).data.items.some((x: any) => x.id === r.data.id)).toBe(false);
    });
  });

  describe("Learning Hub", () => {
    it("keeps individual progress across roadmap edits and scopes division leads", async () => {
      const divisions = (await new Client().get("/api/divisions")).data.items;
      expect(divisions).toHaveLength(3);
      const learner = await registerVerified("Learn Er");
      const stage = (topics: any[]) => [{ title: "Stage A", topics }];
      const topic = (title: string) => ({ title, resources: [{ kind: "reading", title: "Doc", url: "https://example.com/doc" }] });

      const created = await admin.post("/api/roadmaps", { title: `Test roadmap ${uniq()}`, description: "A roadmap for testing the progress rules.", topic: "Testing", difficulty: "beginner", status: "published", divisionId: divisions[0].id, stages: stage([topic("T1"), topic("T2"), topic("T3")]) });
      expect(created.status).toBe(200);
      const doc = (await learner.c.get(`/api/roadmaps/${created.data.slug}`)).data.roadmap;
      const [t1, t2, t3] = doc.stages[0].topics;

      expect((await new Client().post(`/api/roadmaps/topics/${t1.id}/progress`, { done: true })).status).toBe(401);
      expect((await learner.c.post(`/api/roadmaps/topics/${t1.id}/progress`, { done: true })).status).toBe(200);
      expect((await learner.c.post(`/api/roadmaps/topics/${t2.id}/progress`, { done: true })).status).toBe(200);
      expect((await learner.c.post(`/api/roadmaps/${doc.id}/save`, { goal: "Finish this month", saved: true })).status).toBe(200);

      // admin renames + reorders T1/T3 and drops T2 → progress on T1 survives, T2 is archived (record kept)
      const edited = await admin.put(`/api/roadmaps/${doc.id}`, { title: doc.title, description: doc.description, topic: "Testing", difficulty: "beginner", status: "published", divisionId: divisions[0].id, stages: [{ id: doc.stages[0].id, title: "Stage A renamed", topics: [{ ...topic("T3 renamed"), id: t3.id }, { ...topic("T1 renamed"), id: t1.id }, topic("T4 new")] }] });
      expect(edited.status).toBe(200);
      const after = (await learner.c.get(`/api/roadmaps/${created.data.slug}`)).data.roadmap;
      const titles = after.stages[0].topics.map((t: any) => t.title);
      expect(titles).toEqual(["T3 renamed", "T1 renamed", "T4 new"]);
      expect(after.stages[0].topics.find((t: any) => t.id === t1.id).done).toBe(true);
      expect(after.saved).toBe(true);
      expect(after.goal).toBe("Finish this month");
      expect(await db.topicProgress.count({ where: { userId: learner.id, topicId: t2.id } })).toBe(1); // preserved in DB
      expect(await db.roadmapTopic.findUnique({ where: { id: t2.id } })).toMatchObject({ archivedAt: expect.any(Date) });

      // other users' progress is independent
      const other = await registerVerified("Other Learner");
      expect((await other.c.get(`/api/roadmaps/${created.data.slug}`)).data.roadmap.stages[0].topics.some((t: any) => t.done)).toBe(false);

      // division lead scope
      const lead = await makeMember(admin, "Lead Person");
      expect((await lead.c.post("/api/roadmaps", { title: "Lead attempt", description: "Should be forbidden.", topic: "x", difficulty: "beginner", stages: [] })).status).toBe(403);
      expect((await admin.post(`/api/admin/users/${lead.id}/roles`, { action: "grant", role: "division_lead" })).status).toBe(422); // needs a division
      expect((await admin.post(`/api/admin/users/${lead.id}/roles`, { action: "grant", role: "division_lead", divisionId: divisions[0].id })).status).toBe(200);
      const mine = await lead.c.post("/api/roadmaps", { title: `Lead roadmap ${uniq()}`, description: "Created by a division lead.", topic: "Lead", difficulty: "beginner", divisionId: divisions[0].id, stages: [] });
      expect(mine.status).toBe(200);
      expect((await lead.c.post("/api/roadmaps", { title: "Wrong division", description: "Other division here.", topic: "Lead", difficulty: "beginner", divisionId: divisions[1].id, stages: [] })).status).toBe(403);
      expect((await lead.c.post("/api/roadmaps", { title: "No division", description: "Society-wide attempt.", topic: "Lead", difficulty: "beginner", stages: [] })).status).toBe(403);
      // can edit own-division roadmap (including the admin's), cannot touch another division's
      const otherDiv = await admin.post("/api/roadmaps", { title: `Other div ${uniq()}`, description: "Belongs to division two.", topic: "xx", difficulty: "beginner", status: "published", divisionId: divisions[1].id, stages: [] });
      expect((await lead.c.put(`/api/roadmaps/${otherDiv.data.id}`, { title: "Hijack", description: "Trying to edit it.", topic: "x", difficulty: "beginner", stages: [] })).status).toBe(403);
      expect((await lead.c.put(`/api/roadmaps/${doc.id}`, { title: doc.title, description: doc.description, topic: "Testing", difficulty: "beginner", status: "published", stages: [] })).status).toBe(200);
      // and a lead cannot use admin routes or change divisions
      expect((await lead.c.patch(`/api/admin/divisions/${divisions[0].id}`, { name: "Renamed" })).status).toBe(403);
      // learners (non-leads) cannot edit
      expect((await learner.c.put(`/api/roadmaps/${doc.id}`, { title: "x", description: "x".repeat(20), topic: "x", difficulty: "beginner", stages: [] })).status).toBe(403);
    });
  });

  describe("teams", () => {
    it("runs team requests and invitations", async () => {
      const alice = await makeMember(admin, "Alice Team");
      const carol = await makeMember(admin, "Carol Team");
      const reg = await registerVerified("Reg Team");

      const t = await carol.c.post("/api/teams", { name: `Drift Hunters ${uniq()}`, description: "A team to build and evaluate streaming data systems.", objective: "Detect distribution shifts before they affect model quality.", skills: ["python"], positions: 2, maxSize: 3 });
      expect(t.status).toBe(200);

      // join request → lead accepts
      expect((await reg.c.post(`/api/teams/${t.data.id}/requests`, { message: "hi" })).status).toBe(403);
      const r = await alice.c.post(`/api/teams/${t.data.id}/requests`, { message: "I can help with evaluation" });
      expect(r.status).toBe(200);
      expect((await alice.c.post(`/api/teams/${t.data.id}/requests`, {})).status).toBe(409);
      expect((await alice.c.post(`/api/team-requests/${r.data.id}/decision`, { accept: true })).status).toBe(403); // requester cannot self-approve
      expect((await carol.c.post(`/api/team-requests/${r.data.id}/decision`, { accept: true })).status).toBe(200);
      await new Promise((res) => setTimeout(res, 500));
      expect(await db.emailOutbox.count({ where: { toEmail: carol.email, template: "teamJoinRequest" } })).toBe(1);
      expect(await db.emailOutbox.count({ where: { toEmail: alice.email, template: "teamRequestDecision" } })).toBe(1);
      expect(await db.teamMember.count({ where: { teamId: t.data.id } })).toBe(2);

      // invites: only the invitee can answer; only approved members can be invited
      const dave = await makeMember(admin, "Dave Lab");
      expect((await alice.c.post(`/api/teams/${t.data.id}/invites`, { slug: dave.slug })).status).toBe(403); // alice is not lead
      const inv = await carol.c.post(`/api/teams/${t.data.id}/invites`, { slug: dave.slug });
      expect(inv.status).toBe(200);
      expect((await carol.c.post(`/api/team-requests/${inv.data.id}/decision`, { accept: true })).status).toBe(403);
      expect((await dave.c.post(`/api/team-requests/${inv.data.id}/decision`, { accept: true })).status).toBe(200);
      const full = await makeMember(admin, "Erin Lab");
      expect((await full.c.post(`/api/teams/${t.data.id}/requests`, {})).status).toBe(409); // team full (max 3)
      expect((await carol.c.post(`/api/teams/${t.data.id}/invites`, { slug: reg.slug })).status).toBe(404); // non-members cannot be invited

      // lead protections
      expect((await carol.c.del(`/api/teams/${t.data.id}/members/${carol.id}`)).status).toBe(409); // last lead
      expect((await alice.c.del(`/api/teams/${t.data.id}/members/${dave.id}`)).status).toBe(403);
      expect((await carol.c.del(`/api/teams/${t.data.id}/members/${dave.id}`)).status).toBe(200);
      expect((await alice.c.del(`/api/teams/${t.data.id}/members/${alice.id}`)).status).toBe(200); // leaving

    });
  });

  describe("admin governance", () => {
    it("creates a title that can be given straight away, and edits a member's skills", async () => {
      const m = await makeMember(admin, "Title Target");
      const made = await admin.post("/api/admin/roles", { kind: "title", name: `Design Head ${uniq()}` });
      expect(made.status).toBe(200);
      expect(made.data.key).toMatch(/^custom_/);
      expect((await admin.post(`/api/admin/users/${m.id}/roles`, { action: "grant", role: made.data.key })).status).toBe(200);
      expect((await admin.patch(`/api/admin/users/${m.id}/profile`, { skills: ["Python", "Figma"] })).status).toBe(200);
      const p = await db.profile.findFirstOrThrow({ where: { userId: m.id } });
      expect(JSON.parse(p.skills)).toEqual(["Python", "Figma"]);
    });

    it("assigns and revokes roles with audit entries, and protects the last self-lockout", async () => {
      const m = await makeMember(admin, "Role Target");
      expect((await admin.post(`/api/admin/users/${m.id}/roles`, { action: "grant", role: "admin" })).status).toBe(200);
      expect((await m.c.get("/api/admin/stats")).status).toBe(200);
      expect((await admin.post(`/api/admin/users/${m.id}/roles`, { action: "revoke", role: "admin" })).status).toBe(200);
      expect((await m.c.get("/api/admin/stats")).status).toBe(403);
      expect(await db.auditLog.count({ where: { targetId: m.id, action: { in: ["role.grant", "role.revoke"] } } })).toBe(2);
      const me = (await admin.get("/api/auth/me")).data.user;
      expect((await admin.post(`/api/admin/users/${me.id}/roles`, { action: "revoke", role: "admin" })).status).toBe(409);
      expect((await admin.post(`/api/admin/users/${me.id}/status`, { action: "suspend" })).status).toBe(409);
      expect((await admin.post(`/api/admin/users/${m.id}/roles`, { action: "grant", role: "member" })).status).toBe(422); // membership only via applications
      const log = await admin.get("/api/admin/audit");
      expect(log.status).toBe(200);
      expect(log.data.items.length).toBeGreaterThan(0);
    });

    it("allows preassigning an active unverified account without activating its permissions", async () => {
      const c = new Client();
      const email = `role-pending-${uniq()}@test.cortex`;
      expect((await c.post("/api/auth/register", { name: "Pending Role", email, password: PASSWORD })).status).toBe(200);
      const target = await db.user.findUniqueOrThrow({ where: { email }, select: { id: true } });

      expect((await admin.post(`/api/admin/users/${target.id}/roles`, { action: "grant", role: "event_registrations" })).status).toBe(200);
      expect((await c.get("/api/auth/me")).data.user.permissions).not.toContain("event.registrations.view");

      const token = await tokenFromEmail(email, "verifyEmail");
      expect((await c.post("/api/auth/verify", { token })).status).toBe(200);
      expect((await c.get("/api/auth/me")).data.user.permissions).toContain("event.registrations.view");
    });

    it("keeps titles and access levels separate and lets admins create, assign, edit and delete them without escalation", async () => {
      const perms = async (c: Client) => (await c.get("/api/auth/me")).data.user.permissions as string[];
      const roleId = async (key: string) => (await db.role.findUniqueOrThrow({ where: { key } })).id;

      // A title is a public name only: President gives no access; the Administrator access level does, and is never shown.
      const jr = await registerVerified("Junior Officer");
      const before = await perms(jr.c);
      expect((await admin.post(`/api/admin/users/${jr.id}/roles`, { action: "grant", role: "junior_president" })).status).toBe(200);
      expect((await admin.post(`/api/admin/users/${jr.id}/roles`, { action: "grant", role: "president" })).status).toBe(200);
      expect((await perms(jr.c)).sort()).toEqual(before.sort());
      expect((await new Client().get(`/api/members/${jr.slug}`)).data.profile.titles).toEqual(expect.arrayContaining(["Junior President", "President"]));
      expect((await admin.post(`/api/admin/users/${jr.id}/roles`, { action: "grant", role: "event_registrations" })).status).toBe(200);
      expect(await perms(jr.c)).toContain("event.registrations.view");
      expect((await new Client().get(`/api/members/${jr.slug}`)).data.profile.titles).not.toContain("Event registrations");
      await admin.post(`/api/admin/users/${jr.id}/roles`, { action: "revoke", role: "event_registrations" });
      await admin.post(`/api/admin/users/${jr.id}/roles`, { action: "revoke", role: "president" });
      // Nobody gives themselves a public title, even with role.assign.
      const self = await db.user.findUniqueOrThrow({ where: { email: process.env.SEED_ADMIN_EMAIL ?? "admin@cortex.local" } });
      expect((await admin.post(`/api/admin/users/${self.id}/roles`, { action: "grant", role: "president" })).status).toBe(409);
      // A custom title never carries permissions, whatever is sent.
      const titleName = `Event Head ${uniq()}`;
      expect((await admin.post("/api/admin/roles", { kind: "title", name: titleName, permissions: ["user.manage"] })).status).toBe(200);
      const customTitle = await db.role.findFirstOrThrow({ where: { name: titleName }, include: { permissions: true } });
      expect(customTitle.kind).toBe("title");
      expect(customTitle.permissions).toHaveLength(0);
      expect((await admin.put(`/api/admin/roles/${customTitle.id}`, { name: titleName, permissions: ["user.manage"] })).status).toBe(200);
      expect(await db.rolePermission.count({ where: { roleId: customTitle.id } })).toBe(0);
      expect((await admin.del(`/api/admin/roles/${customTitle.id}`)).status).toBe(200);

      // Only settings.manage may create roles; built-in roles stay locked.
      const name = `Event Head ${uniq()}`;
      expect((await jr.c.post("/api/admin/roles", { name, permissions: [] })).status).toBe(403);
      expect((await admin.put(`/api/admin/roles/${await roleId("treasurer")}`, { name: "Treasurer", permissions: [] })).status).toBe(409);
      expect((await admin.post("/api/admin/roles", { name, permissions: ["event.manage", "nope.fake"] })).status).toBe(422);
      expect((await admin.post("/api/admin/roles", { name, permissions: ["event.manage"] })).status).toBe(200);
      expect((await admin.post("/api/admin/roles", { name: name.toUpperCase(), permissions: [] })).status).toBe(409); // names are unique
      const custom = await db.role.findFirstOrThrow({ where: { name } });
      expect(custom.key.startsWith("custom_")).toBe(true);

      // Assigning gives its permissions at once; editing changes them; revoking and deleting take them away.
      const holder = await registerVerified("Event Head Holder");
      expect((await admin.post(`/api/admin/users/${holder.id}/roles`, { action: "grant", role: custom.key })).status).toBe(200);
      expect(await perms(holder.c)).toContain("event.manage");
      expect((await admin.put(`/api/admin/roles/${custom.id}`, { name, permissions: ["event.registrations.view"] })).status).toBe(200);
      expect(await perms(holder.c)).not.toContain("event.manage");
      expect(await perms(holder.c)).toContain("event.registrations.view");

      // A role manager without event permissions can't hand them out, edit or delete roles that carry them, or assign them.
      const managerName = `Role Manager ${uniq()}`;
      expect((await admin.post("/api/admin/roles", { name: managerName, permissions: ["settings.manage", "role.assign", "user.manage"] })).status).toBe(200);
      const managerKey = (await db.role.findFirstOrThrow({ where: { name: managerName } })).key;
      const manager = await registerVerified("Role Manager");
      expect((await admin.post(`/api/admin/users/${manager.id}/roles`, { action: "grant", role: managerKey })).status).toBe(200);
      expect((await manager.c.post("/api/admin/roles", { name: `Sneaky ${uniq()}`, permissions: ["event.manage"] })).status).toBe(403);
      expect((await manager.c.put(`/api/admin/roles/${custom.id}`, { name, permissions: [] })).status).toBe(403);
      expect((await manager.c.del(`/api/admin/roles/${custom.id}`)).status).toBe(403);
      expect((await manager.c.post(`/api/admin/users/${manager.id}/roles`, { action: "grant", role: custom.key })).status).toBe(403);
      // Built-in access levels follow the same rule: no Administrator or Event registrations for a second account the manager controls.
      const alt = await registerVerified("Manager Alt");
      expect((await manager.c.post(`/api/admin/users/${alt.id}/roles`, { action: "grant", role: "admin" })).status).toBe(403);
      expect((await manager.c.post(`/api/admin/users/${alt.id}/roles`, { action: "grant", role: "event_registrations" })).status).toBe(403);
      expect((await manager.c.post(`/api/admin/users/${manager.id}/roles`, { action: "grant", role: "admin" })).status).toBe(403);
      expect(await perms(alt.c)).not.toContain("settings.manage");
      // …nor add admin permissions to a role they hold themselves (another admin must); non-admin ones are fine.
      const ownName = `Own Role ${uniq()}`;
      expect((await admin.post("/api/admin/roles", { name: ownName, permissions: ["blog.create"] })).status).toBe(200);
      const own = await db.role.findFirstOrThrow({ where: { name: ownName } });
      expect((await admin.post(`/api/admin/users/${manager.id}/roles`, { action: "grant", role: own.key })).status).toBe(200);
      expect((await manager.c.put(`/api/admin/roles/${own.id}`, { name: ownName, permissions: ["blog.create", "user.manage"] })).status).toBe(409);
      expect((await manager.c.put(`/api/admin/roles/${own.id}`, { name: ownName, permissions: ["profile.edit_own"] })).status).toBe(200);
      expect((await admin.put(`/api/admin/roles/${own.id}`, { name: ownName, permissions: ["user.manage"] })).status).toBe(200);
      await db.role.delete({ where: { id: own.id } });
      // Nor can it act on accounts above it: suspend, rename or reset an Administrator, or vacate their position.
      const adminUser = await db.user.findUniqueOrThrow({ where: { email: process.env.SEED_ADMIN_EMAIL ?? "admin@cortex.local" }, include: { profile: true } });
      expect((await manager.c.post(`/api/admin/users/${adminUser.id}/status`, { action: "suspend" })).status).toBe(403);
      expect((await manager.c.patch(`/api/admin/users/${adminUser.id}/profile`, { displayName: "Hijacked" })).status).toBe(403);
      expect((await db.user.findUniqueOrThrow({ where: { id: adminUser.id } })).accountStatus).toBe("active");
      const siteName = `Site Editor ${uniq()}`;
      expect((await admin.post("/api/admin/roles", { name: siteName, permissions: ["site.manage"] })).status).toBe(200);
      const siteRole = await db.role.findFirstOrThrow({ where: { name: siteName } });
      const editor = await registerVerified("Site Editor");
      expect((await admin.post(`/api/admin/users/${editor.id}/roles`, { action: "grant", role: siteRole.key })).status).toBe(200);
      const seat = await db.leadershipEntry.create({ data: { group: "leadership", title: "President", name: adminUser.profile!.displayName, profileSlug: adminUser.profile!.slug, year: 2099 } });
      expect((await editor.c.post(`/api/admin/leadership/${seat.id}/vacate`, {})).status).toBe(403);
      await db.leadershipEntry.delete({ where: { id: seat.id } });
      await db.role.delete({ where: { id: siteRole.id } });
      // Taking a role away from someone above you, or deleting a role they hold, is refused even within your permissions.
      const shared = `Shared ${uniq()}`;
      expect((await admin.post("/api/admin/roles", { name: shared, permissions: ["user.manage"] })).status).toBe(200);
      const sharedRole = await db.role.findFirstOrThrow({ where: { name: shared } });
      expect((await admin.post(`/api/admin/users/${alt.id}/roles`, { action: "grant", role: "event_registrations" })).status).toBe(200); // holds what the manager does not
      expect((await admin.post(`/api/admin/users/${alt.id}/roles`, { action: "grant", role: sharedRole.key })).status).toBe(200);
      expect((await manager.c.post(`/api/admin/users/${alt.id}/roles`, { action: "revoke", role: sharedRole.key })).status).toBe(403);
      expect((await manager.c.del(`/api/admin/roles/${sharedRole.id}`)).status).toBe(403);
      expect((await manager.c.put(`/api/admin/roles/${sharedRole.id}`, { name: shared, permissions: [] })).status).toBe(403); // stripping it from alt by editing
      expect((await admin.del(`/api/admin/roles/${sharedRole.id}`)).status).toBe(200);
      // …and a role with admin permissions can't be self-assigned even when you hold them.
      expect((await manager.c.post(`/api/admin/users/${manager.id}/roles`, { action: "grant", role: managerKey })).status).toBe(409);

      expect((await admin.post(`/api/admin/users/${holder.id}/roles`, { action: "revoke", role: custom.key })).status).toBe(200);
      expect(await perms(holder.c)).not.toContain("event.registrations.view");
      expect((await admin.post(`/api/admin/users/${holder.id}/roles`, { action: "grant", role: custom.key })).status).toBe(200);
      expect((await admin.del(`/api/admin/roles/${custom.id}`)).status).toBe(200);
      expect(await perms(holder.c)).not.toContain("event.registrations.view");
      expect((await admin.del(`/api/admin/roles/${await roleId("admin")}`)).status).toBe(409);
      expect(await db.auditLog.count({ where: { action: { in: ["role.create", "role.update", "role.delete"] }, targetId: custom.key } })).toBe(3);

      // clean up
      await db.role.delete({ where: { key: managerKey } });
      await admin.post(`/api/admin/users/${jr.id}/roles`, { action: "revoke", role: "junior_president" });
    });

    it("lets admins manage divisions while blocking members and visitors", async () => {
      const visitor = new Client();
      const member = await makeMember(admin, "Division Permissions");
      const before = (await visitor.get("/api/divisions")).data.items;
      expect(before).toHaveLength(3);

      const input = { name: `Test Division ${uniq()}`, tagline: "Temporary API test division" };
      expect((await visitor.post("/api/admin/divisions", input)).status).toBe(401);
      expect((await member.c.post("/api/admin/divisions", input)).status).toBe(403);

      const created = await admin.post("/api/admin/divisions", input);
      expect(created.status).toBe(200);
      try {
        expect((await visitor.get("/api/divisions")).data.items).toHaveLength(4);
        expect((await admin.patch(`/api/admin/divisions/${created.data.id}`, { ...input, name: `${input.name} Updated` })).status).toBe(200);
      } finally {
        expect((await admin.del(`/api/admin/divisions/${created.data.id}`)).status).toBe(200);
      }
      expect((await visitor.get("/api/divisions")).data.items).toHaveLength(3);
    });
  });

  describe("data isolation & encryption", () => {
    it("never lets one user read or change another user's private data", async () => {
      const a = await makeMember(admin, "Iso Alice");
      const b = await makeMember(admin, "Iso Bob");

      // Drafts: only the author can open, edit or delete them.
      const draft = await a.c.post("/api/posts", { title: `Private draft ${uniq()}`, content: "Not published yet.", status: "draft" });
      expect(draft.status).toBe(200);
      for (const r of [await b.c.get(`/api/posts/${draft.data.id}/edit`), await b.c.patch(`/api/posts/${draft.data.id}`, { title: "Hijacked draft" }), await b.c.del(`/api/posts/${draft.data.id}`)]) expect([403, 404]).toContain(r.status);
      expect((await a.c.get(`/api/posts/${draft.data.id}/edit`)).status).toBe(200);

      // Own-only endpoints return the caller's data, never the other user's.
      await a.c.patch("/api/me/profile", { contactPhone: "+91 90000 00001", showPhone: false });
      const bSettings = await b.c.get("/api/me/profile");
      expect(bSettings.data.raw.contactPhone ?? null).not.toBe("+91 90000 00001");
      expect(JSON.stringify((await b.c.get(`/api/members/${a.slug}`)).data)).not.toContain("90000 00001");
      expect(JSON.stringify((await b.c.get("/api/membership")).data)).not.toContain("Iso Alice");

      // Team settings belong to the team lead.
      const team = await a.c.post("/api/teams", { name: `Iso Team ${uniq()}`, description: "A team that only its lead may edit." });
      expect(team.status).toBe(200);
      expect((await b.c.patch(`/api/teams/${team.data.id}`, { name: "Hijacked team" })).status).toBe(403);
    });

    it("hides event meeting links and stops registering someone else's account email", async () => {
      const startsAt = new Date(Date.now() + 7 * 86400_000).toISOString();
      const ev = await admin.post("/api/admin/events", { title: `Isolation meetup ${uniq()}`, summary: "An online meetup for isolation tests.", description: "We meet online to test who can see the link.", startsAt, meetingUrl: "https://meet.example.com/secret-room", published: true });
      expect(ev.status).toBe(201);
      const anon = await new Client().get(`/api/events/${ev.data.slug}`);
      expect(anon.data.event.meetingUrl).toBeNull();
      expect(anon.data.event.online).toBe(true);
      expect(anon.data.event.createdById).toBeUndefined();
      expect(JSON.stringify((await new Client().get("/api/events")).data)).not.toContain("secret-room");

      const owner = await registerVerified("Event Owner");
      expect((await new Client().post(`/api/events/${ev.data.slug}/register`, { name: "Impostor", email: owner.email, consent: true })).status).toBe(409);
      expect((await owner.c.post(`/api/events/${ev.data.slug}/register`, { name: "Event Owner", email: owner.email, consent: true })).status).toBe(201);
      expect((await owner.c.get(`/api/events/${ev.data.slug}`)).data.event.meetingUrl).toBe("https://meet.example.com/secret-room");
    });

    it("waitlists past capacity and promotes the next person when a seat frees up", async () => {
      const startsAt = new Date(Date.now() + 7 * 86400_000).toISOString();
      const ev = await admin.post("/api/admin/events", { title: `Tiny workshop ${uniq()}`, summary: "A workshop with exactly one seat.", description: "One seat, then a waitlist.", startsAt, capacity: 1, allowWaitlist: true, published: true });
      expect(ev.status).toBe(201);
      // Guests hold nothing until they confirm from their inbox: made-up addresses cannot fill the event.
      const reg = async (name: string) => {
        const email = `${name.toLowerCase()}-${uniq()}@test.cortex`;
        const r = await new Client().post(`/api/events/${ev.data.slug}/register`, { name, email, consent: true });
        expect([r.status, r.data.status, r.data.code]).toEqual([201, "pending", null]); // the code is only in the email
        return email;
      };
      const junk = await reg("Junk");
      const firstEmail = await reg("First");
      const secondEmail = await reg("Second");
      expect(await db.eventRegistration.count({ where: { eventId: ev.data.id, status: "confirmed" } })).toBe(0);
      // re-submitting a pending row keeps the same link valid
      expect((await new Client().post(`/api/events/${ev.data.slug}/register`, { name: "Junk Again", email: junk, consent: true })).status).toBe(201);
      const confirm = async (email: string) => new Client().post("/api/events/confirm", { token: await tokenFromEmail(email, "eventConfirmSeat") });
      const first = await confirm(firstEmail);
      const second = await confirm(secondEmail);
      expect([first.data.status, second.data.status]).toEqual(["confirmed", "waitlisted"]);
      expect((await confirm(firstEmail)).status).toBe(400); // single use
      expect((await new Client().post("/api/events/confirm", { token: "not-a-real-code" })).status).toBe(400);

      const row = await db.eventRegistration.findFirstOrThrow({ where: { eventId: ev.data.id, code: first.data.code } });
      expect((await admin.post(`/api/admin/events/${ev.data.id}/registrations/${row.id}/cancel`)).status).toBe(200);
      expect((await db.eventRegistration.findFirstOrThrow({ where: { eventId: ev.data.id, code: second.data.code } })).status).toBe("confirmed");
    });

    it("signs out every other device but keeps this one", async () => {
      const u = await registerVerified("Two Devices");
      const other = new Client();
      expect((await other.post("/api/auth/login", { email: u.email, password: PASSWORD })).status).toBe(200);
      const r = await u.c.post("/api/auth/logout-others");
      expect(r.status).toBe(200);
      expect(r.data.ended).toBe(1);
      expect((await other.get("/api/auth/me")).data.user).toBeNull();
      expect((await u.c.get("/api/auth/me")).data.user.id).toBe(u.id);
    });

    it("stores private fields encrypted and returns them decrypted to their owner", async () => {
      const u = await registerVerified("Cipher User");
      await u.c.patch("/api/me/profile", { contactEmail: "cipher@example.com", contactPhone: "+91 98765 43210" });
      const [raw] = await db.$queryRaw<{ contactEmail: string; contactPhone: string }[]>`SELECT "contactEmail", "contactPhone" FROM "Profile" WHERE "userId" = ${u.id}`;
      expect(raw!.contactPhone).toMatch(/^enc:v1:/);
      expect(raw!.contactEmail).toMatch(/^enc:v1:/);
      expect(raw!.contactPhone).not.toContain("98765");
      const mine = await u.c.get("/api/me/profile");
      expect(mine.data.raw).toMatchObject({ contactEmail: "cipher@example.com", contactPhone: "+91 98765 43210" });
      // Text shaped like ciphertext is stored encrypted like anything else and reads back unchanged.
      await u.c.patch("/api/me/profile", { contactPhone: "enc:v1:a.b.c" });
      expect((await u.c.get("/api/me/profile")).data.raw.contactPhone).toBe("enc:v1:a.b.c");
      expect((await new Client().get(`/api/members/${u.slug}`)).status).toBe(200);

      const applied = await u.c.post("/api/membership", { fullName: "Cipher User", branch: "CSE", academicYear: "2nd year", collegeEmail: "cipher@college.edu", interests: ["nlp"], skills: ["python"], motivation: "Motivation text that should never sit in the database as plaintext.", answers: await joinAnswers() });
      expect(applied.status).toBe(200);
      const [app] = await db.$queryRaw<{ motivation: string; collegeEmail: string }[]>`SELECT "motivation", "collegeEmail" FROM "MembershipApplication" WHERE "userId" = ${u.id}`;
      expect(app!.motivation).toMatch(/^enc:v1:/);
      expect(app!.collegeEmail).toMatch(/^enc:v1:/);
      // Reads through the app's client come back decrypted (what admins see on /admin/applications).
      const viaApp = await db.membershipApplication.findFirstOrThrow({ where: { userId: u.id } });
      expect(viaApp.motivation).toBe("Motivation text that should never sit in the database as plaintext.");
      expect(viaApp.collegeEmail).toBe("cipher@college.edu");
    });
  });

  describe("maintenance", () => {
    const cron = process.env.CRON_SECRET ? it : it.skip;
    cron("daily cron applies the retention periods and keeps everything recent", async () => {
      const day = 864e5, now = Date.now();
      const old = await db.event.create({ data: { slug: `old-${uniq()}`, title: "Long-past meetup", summary: "Happened over a year ago.", description: "Old.", startsAt: new Date(now - 400 * day), createdById: (await db.user.findFirstOrThrow()).id } });
      const fresh = await db.event.create({ data: { slug: `fresh-${uniq()}`, title: "Recent meetup", summary: "Happened last month.", description: "New.", startsAt: new Date(now - 30 * day), createdById: old.createdById } });
      for (const e of [old, fresh]) await db.eventRegistration.create({ data: { eventId: e.id, name: "Attendee", email: `a-${uniq()}@test.cortex`, code: uniq() } });
      const oldLog = await db.auditLog.create({ data: { action: "test.old", createdAt: new Date(now - 800 * day) } });
      const newLog = await db.auditLog.create({ data: { action: "test.new" } });

      const r = await fetch(`${BASE}/api/cron/email`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
      expect(r.status).toBe(200);
      expect(await db.eventRegistration.count({ where: { eventId: old.id } })).toBe(0);
      expect(await db.eventRegistration.count({ where: { eventId: fresh.id } })).toBe(1);
      expect(await db.auditLog.findUnique({ where: { id: oldLog.id } })).toBeNull();
      expect(await db.auditLog.findUnique({ where: { id: newLog.id } })).not.toBeNull();
      expect((await fetch(`${BASE}/api/cron/email`)).status).toBe(401);
    });

    it("accepts CSP violation reports without an account and answers 204", async () => {
      const r = await fetch(`${BASE}/api/csp-report`, { method: "POST", headers: { "Content-Type": "application/csp-report" }, body: JSON.stringify({ "csp-report": { "document-uri": `${BASE}/`, "effective-directive": "script-src-elem", "blocked-uri": "https://evil.example/x.js" } }) });
      expect(r.status).toBe(204);
      expect((await fetch(`${BASE}/api/csp-report`, { method: "POST", body: "not json" })).status).toBe(400);
      // A report from a page whose URL holds a token is still accepted (the logger drops the query).
      expect((await fetch(`${BASE}/api/csp-report`, { method: "POST", body: JSON.stringify({ "csp-report": { "document-uri": `${BASE}/reset-password?token=secret-reset-token`, "blocked-uri": "inline" } }) })).status).toBe(204);
    });
  });

  describe("two-factor login", () => {
    // The secret only ever leaves the server once, in the setup response, exactly as the user's app would see it.
    const codeFor = (secret: string, offsetSteps = 0) => totpAt(secret, Math.floor(Date.now() / 30_000) + offsetSteps);

    it("needs the password to start, a live code to finish, then a code at every sign-in", async () => {
      const u = await registerVerified("Two Factor");
      await u.c.post("/api/me/welcome", { answers: {} }); // past the welcome step, so sign-in lands where asked
      expect((await u.c.post("/api/me/2fa/setup", { password: "wrong-password-1" })).status).toBe(422);
      const setup = await u.c.post("/api/me/2fa/setup", { password: PASSWORD });
      expect(setup.status).toBe(200);
      expect(setup.data.qr).toContain("<svg");
      const secret = setup.data.secret as string;
      // Stored encrypted, never as the plain secret.
      expect((await db.$queryRaw<{ totpSecret: string }[]>`SELECT "totpSecret" FROM "User" WHERE id = ${u.id}`)[0]!.totpSecret).toMatch(/^enc:v1:/);
      expect((await u.c.post("/api/me/2fa/enable", { code: "000000" })).status).toBe(422);
      const on = await u.c.post("/api/me/2fa/enable", { code: codeFor(secret) });
      expect(on.status).toBe(200);
      const recovery = on.data.recoveryCodes as string[];
      expect(recovery).toHaveLength(10);

      // A correct password alone no longer signs in.
      const c = new Client();
      const login = await c.post("/api/auth/login", { email: u.email, password: PASSWORD, next: "/dashboard" });
      expect(login.status).toBe(200);
      expect(login.data.twoFactor).toBe(true);
      expect(login.data.dest).toBe("/login/2fa?next=%2Fdashboard");
      expect((await c.get("/api/auth/me")).data.user).toBeNull();
      expect((await c.post("/api/auth/login/2fa", { code: "000000" })).status).toBe(401);
      // The code already used to turn 2FA on cannot be replayed; the next one can. Steps come from the server's
      // record, not the clock, so the test cannot flake across a 30 s boundary.
      const used = (await db.user.findUniqueOrThrow({ where: { id: u.id } })).totpLastStep!;
      expect((await c.post("/api/auth/login/2fa", { code: totpAt(secret, used) })).status).toBe(401);
      expect((await c.post("/api/auth/login/2fa", { code: totpAt(secret, used + 1) })).status).toBe(200);
      expect((await c.get("/api/auth/me")).data.user.id).toBe(u.id);
      // The ticket is gone once used.
      expect((await c.post("/api/auth/login/2fa", { code: recovery[0] })).status).toBe(401);

      // A recovery code works once.
      const r = new Client();
      await r.post("/api/auth/login", { email: u.email, password: PASSWORD });
      expect((await r.post("/api/auth/login/2fa", { code: recovery[0] })).status).toBe(200);
      const again = new Client();
      await again.post("/api/auth/login", { email: u.email, password: PASSWORD });
      expect((await again.post("/api/auth/login/2fa", { code: recovery[0] })).status).toBe(401);
      expect((await again.post("/api/auth/login/2fa", { code: recovery[1] })).status).toBe(200);

      // Without a ticket there is nothing to complete.
      expect((await new Client().post("/api/auth/login/2fa", { code: recovery[2] })).status).toBe(401);

      // Turning it off needs a code too.
      expect((await u.c.post("/api/me/2fa/disable", { code: "000000" })).status).toBe(422);
      expect((await u.c.post("/api/me/2fa/disable", { code: recovery[2] })).status).toBe(200);
      const plain = new Client();
      const back = await plain.post("/api/auth/login", { email: u.email, password: PASSWORD });
      expect(back.data.twoFactor).toBe(false);
      expect((await plain.get("/api/auth/me")).data.user.id).toBe(u.id);
    });

    it("refuses setup on an unverified account (it may be squatting someone else's email)", async () => {
      const c = new Client();
      const email = `squat-${uniq()}@test.cortex`;
      expect((await c.post("/api/auth/register", { name: "Squatter", email, password: PASSWORD })).status).toBe(200);
      expect((await c.post("/api/me/2fa/setup", { password: PASSWORD })).status).toBe(403);
    });

    it("lets an admin verify an email whose link never arrived, so it can take a title", async () => {
      const c = new Client();
      const email = `noinbox-${uniq()}@test.cortex`;
      expect((await c.post("/api/auth/register", { name: "No Inbox", email, password: PASSWORD })).status).toBe(200);
      const id = (await c.get("/api/auth/me")).data.user.id as string;
      expect((await c.post(`/api/admin/users/${id}/verify-email`)).status).toBe(403);
      expect((await admin.post(`/api/admin/users/${id}/verify-email`)).status).toBe(200);
      expect((await db.user.findUniqueOrThrow({ where: { id } })).emailVerifiedAt).not.toBeNull();
      expect((await admin.post(`/api/admin/users/${id}/verify-email`)).status).toBe(409);
      expect(await db.auditLog.count({ where: { targetId: id, action: "user.verify_email" } })).toBe(1);
    });

    it("lets a top administrator reset someone's 2FA, and no one else", async () => {
      const u = await registerVerified("Lost Phone");
      const setup = await u.c.post("/api/me/2fa/setup", { password: PASSWORD });
      expect((await u.c.post("/api/me/2fa/enable", { code: codeFor(setup.data.secret) })).status).toBe(200);
      const stranger = await registerVerified("Not An Admin");
      expect((await stranger.c.post(`/api/admin/users/${u.id}/2fa/reset`)).status).toBe(403);
      expect((await admin.post(`/api/admin/users/${u.id}/2fa/reset`)).status).toBe(200);
      expect((await u.c.get("/api/auth/me")).data.user).toBeNull(); // signed out everywhere
      expect(await db.auditLog.count({ where: { targetId: u.id, action: "user.2fa_reset" } })).toBe(1);
      const c = new Client();
      expect((await c.post("/api/auth/login", { email: u.email, password: PASSWORD })).data.twoFactor).toBe(false);
    });
  });

  describe("your data", () => {
    it("exports your own data and none of the secrets", async () => {
      const u = await registerVerified("Data Export");
      await u.c.patch("/api/me/profile", { bio: "I like graphs.", contactPhone: "+91 99999 00000" });
      const r = await u.c.get("/api/me/export");
      expect(r.status).toBe(200);
      expect(r.data.account.email).toBe(u.email);
      expect(r.data.profile.bio).toBe("I like graphs.");
      expect(r.data.profile.contactPhone).toBe("+91 99999 00000"); // decrypted for its owner
      const text = JSON.stringify(r.data);
      for (const secret of ["passwordHash", "totpSecret", "recoveryCodes", "tokenHash", "enc:v1:"]) expect(text).not.toContain(secret);
      expect((await new Client().get("/api/me/export")).status).toBe(401);
    });

    it("never hands an unverified account the guest registrations made under its email", async () => {
      const startsAt = new Date(Date.now() + 7 * 86400_000).toISOString();
      const ev = await admin.post("/api/admin/events", { title: `Guest meetup ${uniq()}`, summary: "A meetup with a guest registration.", description: "Guests register without an account.", startsAt, published: true });
      const email = `guest-${uniq()}@test.cortex`;
      expect((await new Client().post(`/api/events/${ev.data.slug}/register`, { name: "Real Guest", email, consent: true, answers: {} })).status).toBe(201);
      // Someone else signs up with that address but never verifies it.
      const squatter = new Client();
      expect((await squatter.post("/api/auth/register", { name: "Squatter", email, password: PASSWORD })).status).toBe(200);
      expect((await squatter.get("/api/me/export")).data.eventRegistrations).toEqual([]);
      expect((await squatter.post("/api/me/delete", { confirm: "delete my account", password: PASSWORD })).status).toBe(200);
      expect(await db.eventRegistration.count({ where: { eventId: ev.data.id, email } })).toBe(1); // the guest's seat survives
    });

    it("deletes an account: login gone, profile gone, the email free again", async () => {
      const u = await registerVerified("Leaving Soon");
      expect((await u.c.post("/api/me/delete", { confirm: "yes", password: PASSWORD })).status).toBe(422);
      expect((await u.c.post("/api/me/delete", { confirm: "delete my account", password: "wrong-password-1" })).status).toBe(422);
      expect((await u.c.post("/api/me/delete", { confirm: "delete my account", password: PASSWORD })).status).toBe(200);

      expect((await u.c.get("/api/auth/me")).data.user).toBeNull();
      expect((await new Client().post("/api/auth/login", { email: u.email, password: PASSWORD })).status).toBe(401);
      expect((await new Client().get(`/api/members/${u.slug}`)).status).toBe(404);
      const row = await db.user.findUniqueOrThrow({ where: { id: u.id }, include: { profile: true } });
      expect(row.accountStatus).toBe("deleted");
      expect(row.passwordHash).toBeNull();
      expect(row.profile?.displayName).toBe("Deleted member");
      expect(await db.auditLog.count({ where: { targetId: u.id, action: "account.delete" } })).toBe(1);
      // The address can sign up again as a brand-new account.
      expect((await new Client().post("/api/auth/register", { name: "Back Again", email: u.email, password: PASSWORD })).status).toBe(200);
      // Admins cannot "restore" a deleted account.
      expect((await admin.post(`/api/admin/users/${u.id}/status`, { action: "restore" })).status).toBe(409);
    });

    it("needs a live 2FA code to delete an account that uses 2FA", async () => {
      const u = await registerVerified("Careful Leaver");
      const setup = await u.c.post("/api/me/2fa/setup", { password: PASSWORD });
      expect((await u.c.post("/api/me/2fa/enable", { code: totpAt(setup.data.secret, Math.floor(Date.now() / 30_000)) })).status).toBe(200);
      expect((await u.c.post("/api/me/delete", { confirm: "delete my account", password: PASSWORD })).status).toBe(422);
      const used = (await db.user.findUniqueOrThrow({ where: { id: u.id } })).totpLastStep!;
      expect((await u.c.post("/api/me/delete", { confirm: "delete my account", password: PASSWORD, code: totpAt(setup.data.secret, used + 1) })).status).toBe(200);
    });
  });

  describe("structured data and answer engines", () => {
    const ld = async (path: string) => {
      const html = await (await fetch(`${BASE}${path}`)).text();
      return { html, data: [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!)) };
    };

    it("describes the site, events and the join FAQ as schema.org data, with a canonical URL", async () => {
      const home = await ld("/?utm_source=test");
      expect(home.data.flatMap((d) => d["@graph"] ?? []).map((n: { "@type": string }) => n["@type"])).toEqual(["Organization", "WebSite"]);
      expect(home.html).toMatch(/<link rel="canonical" href="https?:\/\/[^"?]+"/); // the query string is not part of it

      const join = await ld("/join");
      const faq = join.data.find((d) => d["@type"] === "FAQPage");
      expect(faq.mainEntity.length).toBeGreaterThan(3);
      expect(join.html).toContain(faq.mainEntity[0].name); // also shown on the page, not only in markup

      const by = (await db.user.findFirstOrThrow()).id;
      const ev = await db.event.create({ data: { slug: `seo-${uniq()}`, title: "Intro to </script> transformers", summary: "A hands-on session.", description: "Details.", startsAt: new Date(Date.now() + 864e5), venue: "Seminar Hall", meetingUrl: "https://meet.example/secret-room", published: true, createdById: by } });
      const page = await ld(`/events/${ev.slug}`);
      const e = page.data.find((d) => d["@type"] === "Event");
      expect(e.name).toBe("Intro to </script> transformers");
      expect(e.eventAttendanceMode).toBe("https://schema.org/MixedEventAttendanceMode");
      expect(JSON.stringify(e)).not.toContain("secret-room"); // the meeting link stays private
    });

    it("serves llms.txt with the main pages", async () => {
      const r = await fetch(`${BASE}/llms.txt`);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toContain("text/plain");
      const text = await r.text();
      expect(text.startsWith("# CORTEX")).toBe(true);
      expect(text).toContain("/join");
      expect(text).toContain("Cortex Club DCE");
    });
  });

  describe("uploads", () => {
    it("accepts images by content and rejects everything else", async () => {
      const u = await registerVerified("Up Loader");
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
      const send = async (bytes: Buffer, name: string, type: string) => {
        const form = new FormData();
        form.append("file", new File([new Uint8Array(bytes)], name, { type }));
        const res = await fetch(`${BASE}/api/me/upload`, { method: "POST", headers: { Cookie: u.c.cookie, Origin: BASE }, body: form });
        return { status: res.status, data: await res.json() };
      };
      const ok = await send(png, "a.png", "image/png");
      expect(ok.status).toBe(200);
      expect(ok.data.url).toMatch(/^\/media\/[\w-]+\.png$/);
      expect((await fetch(`${BASE}${ok.data.url}`)).status).toBe(200);
      expect((await send(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"), "x.png", "image/png")).status).toBe(415);
      expect((await send(Buffer.from("<?php echo 1;"), "x.jpg", "image/jpeg")).status).toBe(415);
    });

    it("deletes a removed or replaced profile photo, unless it is still shown or belongs to someone else", async () => {
      const a = await registerVerified("Photo Owner");
      const b = await registerVerified("Photo Borrower");
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
      const upload = async () => {
        const form = new FormData();
        form.append("file", new File([new Uint8Array(png)], "me.png", { type: "image/png" }));
        const res = await fetch(`${BASE}/api/me/upload`, { method: "POST", headers: { Cookie: a.c.cookie, Origin: BASE }, body: form });
        return (await res.json()).url as string;
      };
      const status = async (url: string) => (await fetch(`${BASE}${url}`)).status;

      // Removing the photo deletes the upload.
      const first = await upload();
      expect((await a.c.patch("/api/me/profile", { avatarUrl: first })).status).toBe(200);
      expect((await a.c.patch("/api/me/profile", { avatarUrl: null })).status).toBe(200);
      expect(await status(first)).toBe(404);
      expect(await db.mediaAsset.count({ where: { filename: first.slice(7) } })).toBe(0);

      // Replacing it keeps the file while someone else's profile still shows it; their removing it deletes nothing.
      const second = await upload();
      expect((await a.c.patch("/api/me/profile", { avatarUrl: second })).status).toBe(200);
      expect((await b.c.patch("/api/me/profile", { avatarUrl: second })).status).toBe(200);
      expect((await a.c.patch("/api/me/profile", { avatarUrl: "/avatars/a01.svg" })).status).toBe(200);
      expect(await status(second)).toBe(200);
      expect((await b.c.patch("/api/me/profile", { avatarUrl: null })).status).toBe(200);
      expect(await status(second)).toBe(200); // b did not upload it, so b's change never deletes it

      // Admin → Media refuses to delete an image that is still shown, and deletes it once nothing shows it.
      const asset = await db.mediaAsset.findFirstOrThrow({ where: { filename: second.slice(7) } });
      expect((await b.c.patch("/api/me/profile", { avatarUrl: second })).status).toBe(200);
      const blocked = await admin.del(`/api/admin/media/${asset.id}`);
      expect(blocked.status).toBe(409);
      expect(JSON.stringify(blocked.data)).toContain("profile photos");
      expect(await status(second)).toBe(200);
      expect((await b.c.patch("/api/me/profile", { avatarUrl: null })).status).toBe(200);
      expect((await admin.del(`/api/admin/media/${asset.id}`)).status).toBe(200);
      expect(await status(second)).toBe(404);
    });
  });

  describe("usernames, welcome step and profile titles", () => {
    it("lets a user pick a unique, valid username and keeps homepage links on rename", async () => {
      const a = await registerVerified("Uname Alice");
      const b = await registerVerified("Uname Bob");
      const wanted = `alice-${uniq()}`.slice(0, 30);
      expect((await a.c.patch("/api/me/profile", { username: "Bad Name!" })).status).toBe(422);
      expect((await a.c.patch("/api/me/profile", { username: "admin" })).status).toBe(422);
      expect((await a.c.patch("/api/me/profile", { username: wanted })).status).toBe(200);
      const taken = await b.c.patch("/api/me/profile", { username: wanted });
      expect(taken.status).toBe(409);
      expect(taken.data.fields.username).toBeTruthy();
      expect((await b.c.get(`/api/me/username-available?u=${wanted}`)).data.available).toBe(false);

      // A homepage position linked to the old username follows the rename, and shows as a tag on the profile.
      const pos = await admin.post("/api/admin/leadership", { group: "leadership", title: `Vice President ${uniq()}`, profileSlug: `@${wanted}`, visible: true, sortOrder: 99 });
      expect(pos.status).toBe(200);
      const renamed = `al-${uniq()}`.slice(0, 30);
      expect((await a.c.patch("/api/me/profile", { username: renamed })).status).toBe(200);
      const entry = await db.leadershipEntry.findFirstOrThrow({ where: { profileSlug: renamed } });
      expect((await new Client().get(`/api/members/${renamed}`)).data.profile.titles).toContain(entry.title);
      expect((await new Client().get(`/api/members/${wanted}`)).status).toBe(404);
      await db.leadershipEntry.delete({ where: { id: entry.id } });
    });

    it("asks new accounts the welcome questions once, and admins can edit anyone's profile", async () => {
      const u = await registerVerified("Welcome Wendy");
      expect((await db.profile.findUniqueOrThrow({ where: { userId: u.id } })).onboardedAt).toBeNull();
      const bad = await u.c.post("/api/me/welcome", { branch: "CSE", answers: { heard_from: "Carrier pigeon" } });
      expect(bad.status).toBe(422);
      const ok = await u.c.post("/api/me/welcome", { branch: "CSE", academicYear: "1st year", skills: ["python"], interests: [], answers: { heard_from: "Instagram" } });
      expect(ok.status).toBe(200);
      const p = await db.profile.findUniqueOrThrow({ where: { userId: u.id } });
      expect(p.onboardedAt).not.toBeNull();
      expect(JSON.parse(p.onboardingAnswers)).toEqual({ heard_from: "Instagram" });

      // Signing in again no longer detours through /welcome.
      const login = await new Client().post("/api/auth/login", { email: u.email, password: PASSWORD });
      expect(login.data.dest).not.toContain("/welcome");

      const other = await registerVerified("Not Admin");
      expect((await other.c.patch(`/api/admin/users/${u.id}/profile`, { displayName: "Hijacked" })).status).toBe(403);
      expect((await admin.patch(`/api/admin/users/${u.id}/profile`, { displayName: "Wendy Edited", academicYear: "2nd year" })).status).toBe(200);
      expect((await db.profile.findUniqueOrThrow({ where: { userId: u.id } })).displayName).toBe("Wendy Edited");
    });

    it("never hands a username that a homepage position points at to someone else", async () => {
      const holder = await registerVerified("Seat Holder");
      const name = `seat-${uniq()}`.slice(0, 30);
      expect((await holder.c.patch("/api/me/profile", { username: name })).status).toBe(200);
      const pos = await admin.post("/api/admin/leadership", { group: "leadership", title: `Treasurer ${uniq()}`, profileSlug: name, visible: true, sortOrder: 99 });
      expect(pos.status).toBe(200);
      const entry = await db.leadershipEntry.findFirstOrThrow({ where: { profileSlug: name } });

      // An orphaned link (no profile behind it any more) still reserves the name.
      await db.leadershipEntry.create({ data: { group: "leadership", name: "Orphan", title: "Orphan seat", year: 2026, profileSlug: `orphan-${name}`.slice(0, 30) } });
      const squatter = await registerVerified("Seat Squatter");
      expect((await squatter.c.patch("/api/me/profile", { username: `orphan-${name}`.slice(0, 30) })).status).toBe(409);

      // Deleting the account vacates the position, so nobody inherits it.
      expect((await holder.c.post("/api/me/delete", { password: PASSWORD, confirm: "delete my account" })).status).toBe(200);
      const after = await db.leadershipEntry.findUniqueOrThrow({ where: { id: entry.id } });
      expect(after.profileSlug).toBeNull();
      expect(after.name).toBe("Vacant");
      await db.leadershipEntry.deleteMany({ where: { OR: [{ id: entry.id }, { profileSlug: `orphan-${name}`.slice(0, 30) }] } });
    });

    it("sends a brand-new account to the welcome step after sign-in", async () => {
      const c = new Client();
      const email = `fresh-${uniq()}@test.cortex`;
      expect((await c.post("/api/auth/register", { name: "Fresh Person", email, password: PASSWORD })).status).toBe(200);
      const login = await new Client().post("/api/auth/login", { email, password: PASSWORD, next: "/events" });
      expect(login.data.dest).toBe(`/welcome?next=${encodeURIComponent("/events")}`);
    });
  });
});
