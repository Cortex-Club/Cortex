import { test as base, expect, type APIRequestContext, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { Pool } from "pg";
import { sampleAnswers, type QuestionRow } from "../tests/join-answers";

export { expect };

// Read-only peeks at the local test database (plain pg: Playwright loads specs as CommonJS, which the generated
// Prisma client does not support). playwright.config.ts has already refused anything but a local DATABASE_URL.
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
export async function sql<T = Record<string, unknown>>(text: string, ...values: unknown[]) {
  return (await pool.query(text, values)).rows as T[];
}

export const PASSWORD = "Sup3rSecret-pass";

/** Valid answers for the required admin-managed join questions currently active. */
export const joinAnswers = async () => sampleAnswers(await sql<QuestionRow>(`SELECT key, type, options, min, max FROM "ApplicationField" WHERE form = 'join' AND active AND required`));
export const uniq = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const randomIp = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

/**
 * Every test gets its own client IP (the app rate-limits sign-ups per IP), skips the opening animation, and has
 * the cookie banner already answered so it never covers what the test clicks.
 */
export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => use({ "X-Forwarded-For": randomIp() }),
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      try { localStorage.setItem("cortex-cookie-choice", "rejected"); } catch {}
      // The opening animation plays on every full load; drop its flag the moment the inline bootstrap sets it.
      new MutationObserver(() => document.documentElement?.removeAttribute("data-loader"))
        .observe(document, { subtree: true, attributes: true, attributeFilter: ["data-loader"] });
    });
    await use(page);
  },
});

/** POST to the API from the page's session (same cookies as the browser). Mutations need a same-site Origin. */
export async function api(req: APIRequestContext, baseURL: string, path: string, data?: unknown, method = "POST") {
  const send = () => req.fetch(path, { method, data: data ?? {}, headers: { Origin: baseURL } });
  // Once, for a keep-alive socket the server closed just as it was reused.
  const res = await send().catch((e: Error) => { if (/ECONNRESET/.test(e.message)) return send(); throw e; });
  return { status: res.status(), data: await res.json().catch(() => ({})) };
}

/** The raw token from the most recent verification / reset email to `to` (tokens are stored hashed). */
export async function tokenFromEmail(to: string, template: "verifyEmail" | "resetPassword") {
  for (let i = 0; i < 40; i++) {
    const [row] = await sql<{ html: string }>(`SELECT html FROM "EmailOutbox" WHERE "toEmail" = $1 AND template = $2 ORDER BY "createdAt" DESC LIMIT 1`, to, template);
    const m = row?.html.match(/token=([\w-]+)/);
    if (m) return m[1]!;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`no ${template} email for ${to}`);
}

export const emailFor = (name: string) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${uniq()}@e2e.cortex`;

/** A verified account signed in on `page` (created through the API for speed; the UI flow has its own test). */
export async function signedInUser(page: Page, baseURL: string, name: string) {
  const email = emailFor(name);
  const reg = await api(page.request, baseURL, "/api/auth/register", { name, email, password: PASSWORD });
  expect(reg.status, JSON.stringify(reg.data)).toBe(200);
  const token = await tokenFromEmail(email, "verifyEmail");
  expect((await api(page.request, baseURL, "/api/auth/verify", { token })).status).toBe(200);
  expect((await api(page.request, baseURL, "/api/me/welcome", { answers: {} })).status).toBe(200);
  const me = await page.request.get("/api/auth/me").then((r) => r.json());
  return { email, id: me.user.id as string, slug: me.user.slug as string };
}

/** A separate browser session signed in as the seeded admin. */
export async function adminSession(browser: Browser, baseURL: string, device: BrowserContextOptions = {}) {
  const ctx = await browser.newContext({ ...device, baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const r = await api(ctx.request, baseURL, "/api/auth/login", { email: process.env.SEED_ADMIN_EMAIL ?? "admin@cortex.local", password: process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!12345" });
  expect(r.status, "seed admin login").toBe(200);
  return ctx;
}

/** Turn a verified account into an approved member (apply + admin approval through the API). */
export async function makeMember(page: Page, browser: Browser, baseURL: string, name: string) {
  const u = await signedInUser(page, baseURL, name);
  const apply = await api(page.request, baseURL, "/api/membership", { fullName: name, branch: "CSE", academicYear: "2nd year", interests: ["nlp"], skills: ["python"], motivation: "I want to build and learn with other people who care about AI.", answers: await joinAnswers() });
  expect(apply.status, JSON.stringify(apply.data)).toBe(200);
  const [app] = await sql<{ id: string }>(`SELECT id FROM "MembershipApplication" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, u.id);
  const admin = await adminSession(browser, baseURL);
  expect((await api(admin.request, baseURL, `/api/admin/applications/${app!.id}/decision`, { decision: "approve" })).status).toBe(200);
  await admin.close();
  return u;
}

/** Points the fake OAuth provider at an identity: the next "Continue with Google/GitHub" signs in as it. */
export async function oauthAs(page: Page, baseURL: string, identity: { id: string; email: string | null; verified: boolean; name: string }) {
  await page.context().addCookies([{ name: "oauth_stub", value: Buffer.from(JSON.stringify(identity)).toString("base64url"), url: baseURL }]);
}

/** Wait until the page's form is hydrated (its submit button turns on); text typed before that is reset by React. */
export async function formReady(page: Page) {
  await expect(page.locator('form[method="post"] button[type="submit"]').first()).toBeEnabled();
}
