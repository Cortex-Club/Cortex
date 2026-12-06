import { test, expect, adminSession, api, emailFor, PASSWORD } from "./fixtures";

const PUBLIC = ["/", "/events", "/articles", "/learn", "/research", "/teams", "/members", "/join", "/login", "/register", "/forgot-password", "/privacy", "/terms", "/brand"];

// Noise from the environment rather than the page: Vercel's analytics scripts only exist on Vercel.
const ignorable = (text: string) => /_vercel\/(insights|speed-insights)|Failed to load resource: the server responded with a status of 404/.test(text);

async function checkPage(page: import("@playwright/test").Page, path: string) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" && !ignorable(m.text())) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  const res = await page.goto(path);
  expect(res?.status(), `${path} status`).toBeLessThan(400);
  await page.waitForLoadState("networkidle").catch(() => {});
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${path} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
  expect(errors, `${path} console errors`).toEqual([]);
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => { try { localStorage.setItem("cortex-theme", t); } catch {} }, theme);
    });

    for (const path of PUBLIC) {
      test(`${path} renders cleanly`, async ({ page }) => {
        const errors: string[] = [];
        page.on("console", (m) => { if (m.type() === "error" && !ignorable(m.text())) errors.push(m.text()); });
        page.on("pageerror", (e) => errors.push(e.message));

        const res = await page.goto(path);
        expect(res?.status(), `${path} status`).toBeLessThan(400);
        await expect(page.locator("main, #main, body").first()).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.waitForLoadState("networkidle").catch(() => {});

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${path} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
        expect(errors, `${path} console errors`).toEqual([]);
      });
    }
  });
}

test("hero stats are fully visible on a 1366×768 laptop", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "laptop viewport only");
  await page.goto("/");
  const stats = page.locator(".hero-stats");
  await expect(stats).toBeVisible();
  const box = await stats.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(768);
});

test("every response carries a nonce-based CSP", async ({ page }) => {
  const res = await page.goto("/");
  const csp = res?.headers()["content-security-policy"] ?? "";
  expect(csp).toMatch(/script-src[^;]*'nonce-/);
});

const SIGNED_IN = ["/dashboard", "/dashboard/articles", "/dashboard/teams", "/dashboard/settings/profile", "/dashboard/settings/account", "/dashboard/settings/notifications", "/dashboard/settings/privacy", "/dashboard/settings/connections", "/dashboard/settings/data", "/articles/write", "/teams/new", "/learn/manage", "/admin", "/admin/applications", "/admin/users", "/admin/events", "/admin/moderation", "/admin/taxonomy", "/admin/research", "/admin/teams", "/admin/website", "/admin/chapters", "/admin/leadership", "/admin/announcements", "/admin/media", "/admin/settings", "/admin/emails", "/admin/audit"];

test("signed-in and admin pages fit the screen without errors", async ({ browser, baseURL }, info) => {
  test.setTimeout(180_000); // 22 pages in a row; each loads in about 1 s alone, slower beside the other workers
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use;
  const ctx = await adminSession(browser, baseURL!, { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { sessionStorage.setItem("cortex-v2-loader", "1"); localStorage.setItem("cortex-cookie-choice", "rejected"); } catch {} });
  for (const path of SIGNED_IN) await test.step(path, () => checkPage(page, path));
  await ctx.close();
});

test("the welcome step fits the screen without errors", async ({ browser, baseURL }, info) => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use;
  const ctx = await browser.newContext({ baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, reducedMotion: "reduce" }); // layout check: no WebGL redraws
  const page = await ctx.newPage();
  const email = emailFor("Welcome Smoke");
  expect((await api(page.request, baseURL!, "/api/auth/register", { name: "Welcome Smoke", email, password: PASSWORD })).status).toBe(200);
  await checkPage(page, "/welcome");
  await expect(page.getByRole("button", { name: "Finish and continue" })).toBeVisible();
  await ctx.close();
});

test("public listings have no search or filter controls", async ({ page }) => {
  for (const path of ["/research", "/learn", "/teams", "/members", "/articles"]) {
    await page.goto(path);
    await expect(page.locator(".filters, .filters-disclosure, input[type=search]")).toHaveCount(0, { timeout: 3000 });
  }
});

test("the account menu closes after picking an item, clicking outside or pressing Escape", async ({ browser, baseURL }, info) => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use;
  const ctx = await adminSession(browser, baseURL!, { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { sessionStorage.setItem("cortex-v2-loader", "1"); localStorage.setItem("cortex-cookie-choice", "rejected"); } catch {} });
  await page.goto("/dashboard");
  const menu = page.locator(".site-header details.user-menu");
  const open = () => menu.locator("summary").click();

  await open();
  await expect(menu).toHaveAttribute("open", "");
  await menu.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/dashboard\/settings/);
  await expect(menu).not.toHaveAttribute("open");

  await open();
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await expect(menu).not.toHaveAttribute("open");

  await open();
  await page.keyboard.press("Escape");
  await expect(menu).not.toHaveAttribute("open");
  await ctx.close();
});

test("admin user search applies while typing, without pressing Enter", async ({ browser, baseURL }, info) => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use;
  const ctx = await adminSession(browser, baseURL!, { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { sessionStorage.setItem("cortex-v2-loader", "1"); localStorage.setItem("cortex-cookie-choice", "rejected"); } catch {} });
  await page.goto("/admin/users");
  const box = page.locator("#q");
  await expect(box).toBeVisible(); // the list streams in; typing into the not-yet-shown copy goes nowhere
  await expect(async () => { // text typed before hydration is ignored, so type again until the page reacts
    await box.fill("");
    await box.pressSequentially("zzqx-nobody", { delay: 30 });
    await expect(page).toHaveURL(/[?&]q=zzqx-nobody/, { timeout: 2000 });
  }).toPass();
  await expect(page.getByText("No accounts match")).toBeVisible();
  await expect(page.locator("#q")).toBeFocused(); // typing is not interrupted by the refresh
  await expect(page.getByText("No matching accounts")).toBeVisible(); // the suggestions box says so too
  await box.press("Escape"); // closes the suggestions, keeps the text
  await expect(page.getByRole("listbox", { name: "Matching accounts" })).toHaveCount(0);
  await expect(box).toHaveValue("zzqx-nobody");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect(page.locator("#q")).toHaveValue("");
  // suggestions: the seed admin shows up under the box, and picking it narrows the list to that account
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@cortex.local";
  await page.locator("#q").pressSequentially(adminEmail.slice(0, 8), { delay: 30 });
  const option = page.getByRole("listbox", { name: "Matching accounts" }).getByRole("option").filter({ hasText: adminEmail });
  await expect(option).toBeVisible();
  await option.click();
  await expect(page.locator("#q")).toHaveValue(adminEmail);
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(adminEmail);
  await expect(page.getByRole("listbox", { name: "Matching accounts" })).toHaveCount(0); // the box closes after a pick
  await ctx.close();
});
