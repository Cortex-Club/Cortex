import { db } from "../src/lib/db";
import { sampleAnswers } from "./join-answers";

/** Valid answers for the required admin-managed join questions currently active. */
export const joinAnswers = async () => sampleAnswers(await db.applicationField.findMany({ where: { form: "join", active: true, required: true } }));

export const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";
export { db };

export async function serverUp(): Promise<boolean> {
  try {
    const r = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(45000) });
    return r.ok;
  } catch {
    return false;
  }
}

/** A tiny cookie-keeping client. Each instance is one browser session. */
export class Client {
  cookie = "";
  constructor(private ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`) {}

  async req(method: string, path: string, body?: unknown) {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Cookie: this.cookie, "X-Forwarded-For": this.ip, Origin: BASE },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    // A tiny cookie jar: the session plus anything else the API sets (e.g. the two-factor sign-in ticket).
    const jar = new Map(this.cookie.split("; ").filter(Boolean).map((p) => [p.split("=")[0]!, p] as const));
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const name = pair.split("=")[0]!;
      if (/^[^=]+=;|Max-Age=0|expires=Thu, 01 Jan 1970/i.test(c)) jar.delete(name);
      else jar.set(name, pair);
    }
    this.cookie = [...jar.values()].join("; ");
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data: data as Record<string, any> };
  }
  get = (p: string) => this.req("GET", p);
  post = (p: string, b?: unknown) => this.req("POST", p, b ?? {});
  put = (p: string, b?: unknown) => this.req("PUT", p, b ?? {});
  patch = (p: string, b?: unknown) => this.req("PATCH", p, b ?? {});
  del = (p: string) => this.req("DELETE", p);
}

export const uniq = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const PASSWORD = "Sup3rSecret-pass";

/** Pull the most recent raw token out of the queued verification / reset email (tokens are stored hashed). */
export async function tokenFromEmail(to: string, template: "verifyEmail" | "resetPassword" | "eventConfirmSeat") {
  for (let i = 0; i < 20; i++) {
    const row = await db.emailOutbox.findFirst({ where: { toEmail: to, template }, orderBy: { createdAt: "desc" } });
    const m = row?.html.match(/token=([\w-]+)/);
    if (m) return m[1];
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`no ${template} email for ${to}`);
}

export async function registerVerified(name: string) {
  const c = new Client();
  const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${uniq()}@test.cortex`;
  const reg = await c.post("/api/auth/register", { name, email, password: PASSWORD });
  if (reg.status !== 200) throw new Error(`register failed: ${JSON.stringify(reg)}`);
  const token = await tokenFromEmail(email, "verifyEmail");
  const v = await c.post("/api/auth/verify", { token });
  if (v.status !== 200) throw new Error(`verify failed: ${JSON.stringify(v)}`);
  const me = await c.get("/api/auth/me");
  return { c, email, id: me.data.user.id as string, slug: me.data.user.slug as string };
}

export async function adminClient() {
  const c = new Client();
  const r = await c.post("/api/auth/login", { email: process.env.SEED_ADMIN_EMAIL ?? "admin@cortex.local", password: process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!12345" });
  if (r.status !== 200) throw new Error(`admin login failed: ${JSON.stringify(r)}`);
  return c;
}

/** Register, verify, apply, and have the admin approve → an approved CORTEX member. */
export async function makeMember(admin: Client, name: string) {
  const u = await registerVerified(name);
  const apply = await u.c.post("/api/membership", { fullName: name, branch: "CSE", academicYear: "2nd year", interests: ["nlp"], skills: ["python"], motivation: "I want to build and learn with other people who care about AI.", answers: await joinAnswers() });
  if (apply.status !== 200) throw new Error(`apply failed: ${JSON.stringify(apply)}`);
  const app = await db.membershipApplication.findFirstOrThrow({ where: { userId: u.id }, orderBy: { createdAt: "desc" } });
  const d = await admin.post(`/api/admin/applications/${app.id}/decision`, { decision: "approve" });
  if (d.status !== 200) throw new Error(`approve failed: ${JSON.stringify(d)}`);
  return u;
}
