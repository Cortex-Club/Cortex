import { test, expect, api, emailFor, tokenFromEmail, PASSWORD, formReady, signedInUser, sql } from "./fixtures";
import { totpAt } from "../src/lib/totp";

// These tests are about the forms, not the backdrop. With reduced motion the WebGL light draws once and stops,
// instead of redrawing every frame in software rendering and starving the 2-core CI runner.
test.use({ reducedMotion: "reduce" });

test("sign up, verify email, sign out, sign back in, reset the password", async ({ page, baseURL }) => {
  test.setTimeout(90_000); // six auth pages in a row
  const email = emailFor("Ui Signup");

  await page.goto("/register");
  await formReady(page);
  await page.getByLabel("Full name").fill("Ui Signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/verify-email/);

  await page.goto(`/verify-email?token=${await tokenFromEmail(email, "verifyEmail")}`);
  await page.getByRole("button", { name: "Verify my email" }).click();
  await expect(page.getByText("Your email is verified")).toBeVisible();

  await api(page.request, baseURL!, "/api/auth/logout");
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await formReady(page);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/welcome/);
  expect((await page.request.get("/api/auth/me").then((r) => r.json())).user.email).toBe(email);
  await formReady(page);
  await page.getByLabel("Year").selectOption("1st year");
  await page.getByRole("button", { name: "Finish and continue" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  await api(page.request, baseURL!, "/api/auth/logout");
  await page.goto("/forgot-password");
  await formReady(page);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.goto(`/reset-password?token=${await tokenFromEmail(email, "resetPassword")}`);
  await formReady(page);
  await page.getByLabel("New password").fill("Brand-new-passw0rd");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/login/); // the reset form sends you to sign in
  expect((await api(page.request, baseURL!, "/api/auth/login", { email, password: "Brand-new-passw0rd" })).status).toBe(200);
});

test("the dashboard and settings need a signed-in user", async ({ page }) => {
  for (const path of ["/dashboard", "/dashboard/settings", "/insights/write"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }
});

test("turn on two-factor login in Settings, then sign in with a code", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const { email, id } = await signedInUser(page, baseURL!, "Ui Two Factor");
  await page.goto("/dashboard/settings/account");
  const card = page.locator("section", { has: page.locator("#s-2fa") });
  await card.getByLabel("Current password").fill(PASSWORD);
  await card.getByRole("button", { name: "Set up two-factor login" }).click();
  await expect(page.getByRole("img", { name: "QR code for your authenticator app" })).toBeVisible();
  const secret = (await page.locator("code").filter({ hasText: /^[A-Z2-7 ]{16,}$/ }).innerText()).replace(/\s/g, "");
  await card.getByLabel(/Code from your app/).fill(totpAt(secret, Math.floor(Date.now() / 30_000)));
  await card.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("Save these recovery codes now.")).toBeVisible();
  await page.getByRole("button", { name: "I saved them" }).click();
  await expect(page.getByText(/On\. 10 recovery codes left/)).toBeVisible();

  await api(page.request, baseURL!, "/api/auth/logout");
  await page.goto("/login?next=/dashboard");
  await formReady(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login\/2fa/);
  await formReady(page);
  // The step after the one used to turn it on, read from the database so a 30 s boundary cannot flake it.
  const [{ totpLastStep }] = await sql<{ totpLastStep: number }>(`SELECT "totpLastStep" FROM "User" WHERE id = $1`, id);
  await page.getByLabel("Code").fill(totpAt(secret, totpLastStep + 1));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  expect((await page.request.get("/api/auth/me").then((r) => r.json())).user.email).toBe(email);
});
