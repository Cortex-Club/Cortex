import { test, expect, api, adminSession, makeMember, signedInUser } from "./fixtures";

test("another user cannot open someone's draft or its editor", async ({ page, browser, baseURL }) => {
  await makeMember(page, browser, baseURL!, "Draft Author");
  const draft = await api(page.request, baseURL!, "/api/posts", { title: "My private draft", content: "nobody else should see this", status: "draft" });
  expect(draft.status).toBe(200);
  const id = draft.data.post?.id ?? draft.data.id;
  const slug = draft.data.post?.slug ?? draft.data.slug;

  const other = await browser.newContext({ baseURL });
  const otherPage = await other.newPage();
  await makeMember(otherPage, browser, baseURL!, "Nosy Member");
  for (const path of [`/articles/edit/${id}`, `/articles/${slug}`]) {
    // These routes stream (loading.tsx), so the status is already sent; the not-found page is what matters.
    await otherPage.goto(path);
    await expect(otherPage.getByRole("heading", { name: "This page isn’t here." }), path).toBeVisible();
    await expect(otherPage.getByText("nobody else should see this")).toHaveCount(0);
  }
  expect((await otherPage.request.get(`/api/posts/${id}/edit`)).status()).toBe(404);
  await other.close();

  // Signed-out visitors are sent to sign in, not shown the editor.
  const anon = await browser.newContext({ baseURL });
  const anonPage = await anon.newPage();
  await anonPage.goto(`/articles/edit/${id}`);
  await expect(anonPage).toHaveURL(/\/login/);
  await anon.close();
});

test("settings show only your own contact details", async ({ page, browser, baseURL }) => {
  await signedInUser(page, baseURL!, "Private Person");
  expect((await api(page.request, baseURL!, "/api/me/profile", { contactPhone: "+91 98765 43210" }, "PATCH")).status).toBeLessThan(300);

  const other = await browser.newContext({ baseURL });
  const otherPage = await other.newPage();
  await signedInUser(otherPage, baseURL!, "Someone Else");
  await otherPage.goto("/dashboard/settings/privacy");
  await expect(otherPage.getByText("98765 43210")).toHaveCount(0);
  await other.close();
});

test("the email outbox is admin-only and never shows sign-in links", async ({ page, browser, baseURL }) => {
  const u = await signedInUser(page, baseURL!, "Outbox Check"); // sends a verification email
  await page.goto("/admin/emails");
  await expect(page.getByRole("heading", { name: "This page isn’t here." })).toBeVisible();

  const admin = await adminSession(browser, baseURL!);
  const adminPage = await admin.newPage();
  await adminPage.goto(`/admin/emails?to=${encodeURIComponent(u.email)}`);
  await expect(adminPage.getByRole("cell", { name: u.email })).toBeVisible();
  expect(await adminPage.content()).not.toContain("token=");
  await admin.close();
});
