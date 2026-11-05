import { test, expect, api, adminSession, sql, signedInUser, formReady } from "./fixtures";

test("apply through /join, get approved, write as a member", async ({ page, browser, baseURL }) => {
  const u = await signedInUser(page, baseURL!, "Join Applicant");
  await page.goto("/join");
  await formReady(page);
  await page.getByLabel("Full name").fill("Join Applicant");
  // Branch, year, and any required questions an admin added: take the first real option of each.
  for (const select of await page.locator("form select[required]").all()) await select.selectOption({ index: 1 });
  const interests = page.getByLabel("Technical interests");
  await interests.fill("nlp");
  await page.getByLabel("Why do you want to join CORTEX?").fill("I want to build and learn with other people who care about AI.");
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByText("Your application is in")).toBeVisible(); // the page refreshes into this

  // Stored encrypted, shown back to the applicant in plain text.
  const [app] = await sql<{ id: string; motivation: string }>(`SELECT id, motivation FROM "MembershipApplication" WHERE "userId" = $1`, u.id);
  expect(app!.motivation).toMatch(/^enc:v1:/);

  const admin = await adminSession(browser, baseURL!);
  expect((await api(admin.request, baseURL!, `/api/admin/applications/${app!.id}/decision`, { decision: "approve" })).status).toBe(200);
  await admin.close();

  await page.reload();
  await expect(page.getByText("You are a CORTEX Community member")).toBeVisible();
  await page.goto("/insights/write");
  await expect(page).toHaveURL(/\/insights\/write/);
});
