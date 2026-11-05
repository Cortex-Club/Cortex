import { test, expect, api, emailFor, tokenFromEmail, PASSWORD, formReady } from "./fixtures";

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
  await expect(page).not.toHaveURL(/\/login/);
  expect((await page.request.get("/api/auth/me").then((r) => r.json())).user.email).toBe(email);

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
