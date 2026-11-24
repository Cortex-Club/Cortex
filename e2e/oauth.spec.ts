import { test, expect, api, sql, emailFor, oauthAs, signedInUser, uniq, PASSWORD, formReady } from "./fixtures";

// About the sign-in flow, not the backdrop: reduced motion stops the WebGL light redrawing in software rendering.
test.use({ reducedMotion: "reduce" });

const userByEmail = async (email: string) => (await sql<{ id: string; passwordHash: string | null; avatarUrl: string | null }>(`SELECT u.id, u."passwordHash", p."avatarUrl" FROM "User" u JOIN "Profile" p ON p."userId" = u.id WHERE u.email = $1`, email))[0]!;
const providersOf = async (userId: string) => (await sql<{ provider: string }>(`SELECT provider FROM "OAuthAccount" WHERE "userId" = $1 ORDER BY provider`, userId)).map((r) => r.provider);

const me = async (page: import("@playwright/test").Page) => (await page.request.get("/api/auth/me").then((r) => r.json())).user;

test("Continue with Google creates a verified, password-less account", async ({ page, baseURL }) => {
  const email = emailFor("Google New");
  await oauthAs(page, baseURL!, { id: `g-${uniq()}`, email, verified: true, name: "Google Newcomer" });
  await page.goto("/register");
  await page.getByRole("link", { name: "Sign up with Google" }).click();
  // A new account picks a username first; the Google photo is already imported.
  await expect(page).toHaveURL(/\/welcome/);
  await formReady(page);
  expect((await userByEmail(email)).avatarUrl ?? "").toMatch(/^\/media\//);
  await expect(page.getByText("Your photo from Google/GitHub", { exact: false })).toBeVisible();
  const username = `gnew-${uniq()}`.slice(0, 30);
  await page.getByLabel("Username").fill(username);
  await expect(page.getByText(/Available/)).toBeVisible();
  await page.getByLabel("Branch").selectOption("CSE");
  await page.getByRole("radio", { name: "Instagram" }).click();
  await page.getByRole("button", { name: "Finish and continue" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText(`@${username}`)).toBeVisible();
  const user = await me(page);
  expect(user).toMatchObject({ email, name: "Google Newcomer", emailVerified: true });
  expect((await userByEmail(email)).passwordHash).toBeNull();

  await page.goto("/dashboard/settings/account");
  await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
  await page.goto("/dashboard/settings/connections");
  await expect(page.getByRole("button", { name: "Disconnect" })).toBeVisible(); // Google is connected
  await expect(page.getByRole("link", { name: "Connect", exact: true })).toBeVisible(); // GitHub is not
});

test("GitHub sign-in links to the existing account with the same verified email", async ({ page, browser, baseURL }) => {
  const owner = await browser.newContext({ baseURL });
  const ownerPage = await owner.newPage();
  const existing = await signedInUser(ownerPage, baseURL!, "Linked Owner");
  await owner.close();

  await oauthAs(page, baseURL!, { id: `${Date.now()}`, email: existing.email, verified: true, name: "Linked Owner" });
  await page.goto("/login");
  await page.getByRole("link", { name: "Continue with GitHub" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  expect((await me(page)).id).toBe(existing.id);
  // Linking fills the empty GitHub link and photo from the provider.
  const [p] = await sql<{ githubUrl: string | null; avatarUrl: string | null }>(`SELECT "githubUrl", "avatarUrl" FROM "Profile" WHERE "userId" = $1`, existing.id);
  expect(p.githubUrl).toBe("https://github.com/linked-owner");
  expect(p.avatarUrl ?? "").toMatch(/^\/media\//);
  expect(await providersOf(existing.id)).toEqual(["github"]);
  // The password still works too.
  expect((await api(page.request, baseURL!, "/api/auth/login", { email: existing.email, password: PASSWORD })).status).toBe(200);
});

test("a squatter who registered someone else's email loses the account when the owner signs in", async ({ page, browser, baseURL }) => {
  const victimEmail = emailFor("Real Owner");
  const squat = await browser.newContext({ baseURL });
  const squatPage = await squat.newPage();
  expect((await api(squat.request, baseURL!, "/api/auth/register", { name: "Squatter", email: victimEmail, password: PASSWORD })).status).toBe(200);
  // Unverified, so it cannot attach its own GitHub login in advance.
  await oauthAs(squatPage, baseURL!, { id: `${Date.now()}`, email: `squatter-${uniq()}@e2e.cortex`, verified: true, name: "Squatter" });
  await squatPage.goto("/api/auth/oauth/github/start");
  await squatPage.waitForLoadState();
  expect(await providersOf((await userByEmail(victimEmail)).id)).toEqual([]);

  await oauthAs(page, baseURL!, { id: `g-${uniq()}`, email: victimEmail, verified: true, name: "Real Owner" });
  await page.goto("/login");
  await page.getByRole("link", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/\/welcome/); // the account is new to its real owner

  const user = await userByEmail(victimEmail);
  expect(user.passwordHash).toBeNull(); // squatter's password is gone
  expect(await providersOf(user.id)).toEqual(["google"]);
  expect((await squat.request.get("/api/auth/me").then((r) => r.json())).user).toBeNull(); // and their session
  expect((await api(squat.request, baseURL!, "/api/auth/login", { email: victimEmail, password: PASSWORD })).status).toBe(401);
  await squat.close();
});

test("a provider email that is not verified is refused", async ({ page, baseURL }) => {
  await oauthAs(page, baseURL!, { id: `g-${uniq()}`, email: emailFor("Unverified"), verified: false, name: "Unverified" });
  await page.goto("/login");
  await page.getByRole("link", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/\/login\?oauth_error=unverified/);
  await expect(page.locator("p.alert")).toContainText("isn't verified");
});

test("connect and disconnect from Settings", async ({ page, baseURL }) => {
  const u = await signedInUser(page, baseURL!, "Settings Linker");
  await oauthAs(page, baseURL!, { id: `g-${uniq()}`, email: u.email, verified: true, name: "Settings Linker" });
  await page.goto("/dashboard/settings/connections");
  const google = page.locator(".connected li", { hasText: "Google" });
  await google.getByRole("link", { name: "Connect" }).click();
  await expect(page).toHaveURL(/oauth_linked=google/);
  await expect(page.locator(".connected li", { hasText: "Google" }).getByRole("button", { name: "Disconnect" })).toBeVisible();

  await page.locator(".connected li", { hasText: "Google" }).getByRole("button", { name: "Disconnect" }).click();
  // The in-page confirm dialog (not a browser pop-up): confirm with its action button.
  await page.locator("dialog.confirm-dialog[open] button[type=submit]").click();
  await expect(page.locator(".connected li", { hasText: "Google" }).getByRole("link", { name: "Connect" })).toBeVisible();
  expect(await providersOf(u.id)).toEqual([]);
});

test("connecting a new sign-in method needs a recent sign-in", async ({ page, baseURL }) => {
  const u = await signedInUser(page, baseURL!, "Stale Session");
  // As if this session cookie had been stolen an hour ago.
  await sql(`UPDATE "Session" SET "createdAt" = now() - interval '1 hour' WHERE "userId" = $1`, u.id);
  await oauthAs(page, baseURL!, { id: `g-${uniq()}`, email: `thief-${uniq()}@e2e.cortex`, verified: true, name: "Thief" });
  await page.goto("/dashboard/settings/connections");
  await page.locator(".connected li", { hasText: "Google" }).getByRole("link", { name: "Connect" }).click();
  await expect(page).toHaveURL(/oauth_error=reauth/);
  await expect(page.getByText("sign in again, then connect it within 10 minutes")).toBeVisible();
  expect(await providersOf(u.id)).toEqual([]);
});
