// Screenshots every page as a visitor, a learner, a member and the admin, at phone/tablet/desktop widths in both
// themes, into test-results/review/<label>/. Local only: run against `npm run dev` (never a production server).
//   node scripts/ui-review.mjs [label] [route-filter]
// Accounts: SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD and SEED_TEST_PASSWORD (learner@ / member@cortex.test) from .env.
import { chromium } from "playwright";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.env.REVIEW_BASE_URL ?? "http://localhost:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("Refusing: review only runs against a local server.");
const env = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const get = (k) => (env.match(new RegExp(`^${k}="?([^"\\r\\n]*)`, "m")) || [])[1] ?? "";
const [label = "current", only = ""] = process.argv.slice(2);
const out = new URL(`../test-results/review/${label}/`, import.meta.url);
fs.mkdirSync(out, { recursive: true });

const PUBLIC = ["/", "/events", "/insights", "/learn", "/research", "/problems", "/teams", "/members", "/team", "/join", "/login", "/register", "/privacy", "/members/test-member"];
const SIGNED_IN = ["/dashboard", "/dashboard/articles", "/dashboard/teams", "/dashboard/settings/profile", "/dashboard/settings/account", "/dashboard/settings/data", "/members/test-member", "/insights/write"];
const ADMIN = ["/admin", "/admin/users", "/admin/settings", "/admin/website", "/admin/leadership", "/admin/applications", "/admin/events", "/admin/moderation", "/admin/emails", "/admin/audit"];
const WIDTHS = (process.env.REVIEW_WIDTHS ?? "375x812,768x1024,1366x900").split(",").map((s) => s.split("x").map(Number));
const people = [
  { who: "visitor", routes: PUBLIC },
  { who: "learner", email: "learner@cortex.test", password: get("SEED_TEST_PASSWORD"), routes: SIGNED_IN },
  { who: "member", email: "member@cortex.test", password: get("SEED_TEST_PASSWORD"), routes: SIGNED_IN },
  { who: "admin", email: get("SEED_ADMIN_EMAIL") || "admin@cortex.local", password: get("SEED_ADMIN_PASSWORD"), routes: ADMIN },
];

const browser = await chromium.launch();
const problems = [];
for (const p of people) {
  if (!p.routes.some((r) => r.includes(only))) continue; // no pages to check: don't spend a sign-in
  for (const theme of ["dark", "light"]) {
    // Reuse a saved session so repeated runs don't hit the sign-in rate limit (test-results/ is git-ignored).
    const saved = fileURLToPath(new URL(`../test-results/review/.session-${p.who}.json`, import.meta.url));
    const ctx = await browser.newContext(p.email && fs.existsSync(saved) ? { storageState: saved } : {});
    await ctx.route(/\/_next\/(webpack-)?hmr/, (r) => r.abort()); // dev live-reload ("HMR hash mismatch") would keep reloading the page under us
    await ctx.addInitScript((t) => { try { localStorage.setItem("cortex-theme", t); sessionStorage.setItem("cortex-v2-loader", "1"); localStorage.setItem("cortex-cookie-choice", "rejected"); } catch {} }, theme);
    if (p.email && !(await (await ctx.request.get(`${BASE}/api/auth/me`)).json()).user) {
      const r = await ctx.request.post(`${BASE}/api/auth/login`, { data: { email: p.email, password: p.password }, headers: { origin: BASE } });
      if (r.status() !== 200) { problems.push(`${p.who}: sign-in failed (${r.status()})`); await ctx.close(); continue; }
      await ctx.storageState({ path: saved });
    }
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    for (const route of p.routes.filter((r) => r.includes(only))) {
      for (const [w, h] of WIDTHS) {
        await page.setViewportSize({ width: w, height: h });
        errors.length = 0;
        const res = await page.goto(BASE + route, { waitUntil: "load", timeout: 60000 }).catch((e) => ({ status: () => String(e).slice(0, 80) }));
        let sideways = 0;
        const name = `${p.who}_${theme}_${w}${route.replace(/\//g, "_") || "_home"}.png`;
        for (let i = 0; i < 3; i++) {
          try { // a page may still redirect (sign-in guards, welcome step) while we measure it
            await page.waitForLoadState("load"); await page.waitForTimeout(900);
            // Scroll through once so scroll-triggered reveals have run before the full-page capture.
            await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
            await page.waitForTimeout(500);
            sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            await page.screenshot({ path: fileURLToPath(new URL(name, out)), fullPage: true });
            break;
          } catch (e) { if (i === 2) problems.push(`${name}: ${String(e).slice(0, 100)}`); }
        }
        if (page.url() !== BASE + route) problems.push(`${name}: redirected to ${page.url().replace(BASE, "")}`);
        const code = res ? res.status() : 0;
        if (code >= 400 || typeof code === "string") problems.push(`${name}: HTTP ${code}`);
        if (sideways > 1) problems.push(`${name}: scrolls sideways by ${sideways}px`);
        if (errors.length) problems.push(`${name}: console ${errors[0].slice(0, 120)}`);
      }
    }
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(new URL("problems.txt", out), problems.join("\n"));
console.log(`Screenshots in test-results/review/${label}/ · ${problems.length} problem(s)`);
for (const x of problems.slice(0, 40)) console.log(" -", x);
