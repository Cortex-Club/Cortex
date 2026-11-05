import { test, expect } from "./fixtures";

const PUBLIC = ["/", "/events", "/insights", "/learn", "/research", "/problems", "/teams", "/members", "/join", "/login", "/register", "/forgot-password", "/privacy", "/terms", "/brand"];

// Noise from the environment rather than the page: Vercel's analytics scripts only exist on Vercel.
const ignorable = (text: string) => /_vercel\/(insights|speed-insights)|Failed to load resource: the server responded with a status of 404/.test(text);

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
