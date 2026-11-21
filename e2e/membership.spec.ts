import { test, expect, api, adminSession, sql, signedInUser, joinAnswers } from "./fixtures";

test("apply through /join, get approved, write as a member", async ({ page, browser, baseURL }) => {
  const u = await signedInUser(page, baseURL!, "Join Applicant");
  await page.goto("/join");
  // The application comes in steps: fill what the current step shows, then Next, until Submit appears.
  const next = page.getByRole("button", { name: /^Next:/ });
  await expect(next).toBeEnabled(); // hydrated: text typed before that is reset by React
  const answers = Object.entries(await joinAnswers());
  // A step hides whole .field wrappers, so "on this step" means inside a field that is not hidden.
  const shown = async (sel: string) => (await page.locator(`.field:not([hidden]) ${sel}`).count()) > 0;
  for (let step = 0; step < 8; step++) {
    if (await page.getByLabel("Full name").isVisible()) await page.getByLabel("Full name").fill("Join Applicant");
    // Branch, year, and any required questions an admin added: take the first real option of each.
    for (const select of await page.locator(".field:not([hidden]) select[required]").all()) await select.selectOption({ index: 1 });
    if (await page.getByLabel("Technical interests").isVisible()) await page.getByLabel("Technical interests").fill("nlp");
    const why = page.getByLabel("Why do you want to join CORTEX?");
    if (await why.isVisible()) await why.fill("I want to build and learn with other people who care about AI.");
    // Required admin questions on this step: type the text answers, click the radio and checkbox options.
    for (const [key, val] of answers) {
      const name = `answers.${key}`;
      if (Array.isArray(val)) { for (const v of val) if (await shown(`input[type=checkbox][name="${name}"][value="${v}"]`)) await page.locator(`input[type=checkbox][name="${name}"][value="${v}"]`).check(); }
      else if (await shown(`input[type=radio][name="${name}"][value="${val}"]`)) await page.locator(`input[type=radio][name="${name}"][value="${val}"]`).check();
      else if (await shown(`select[name="${name}"]`)) await page.locator(`select[name="${name}"]`).selectOption(val);
      else if (await shown(`[name="${name}"]`)) await page.locator(`[name="${name}"]`).fill(val);
    }
    if (!(await next.isVisible())) break;
    await next.click();
  }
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
