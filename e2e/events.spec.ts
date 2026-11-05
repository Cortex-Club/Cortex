import { test, expect, api, adminSession, signedInUser, uniq, formReady } from "./fixtures";

test("register for an event and get the meeting link", async ({ page, browser, baseURL }) => {
  const admin = await adminSession(browser, baseURL!);
  const startsAt = new Date(Date.now() + 7 * 86400_000).toISOString();
  const ev = await api(admin.request, baseURL!, "/api/admin/events", { title: `E2E meetup ${uniq()}`, summary: "An online meetup for the browser tests.", description: "We meet online to check registration works end to end.", startsAt, meetingUrl: "https://meet.example.com/e2e-room", published: true, buttonLabel: "Save my seat" });
  expect(ev.status, JSON.stringify(ev.data)).toBe(201);
  await admin.close();

  await page.goto(`/events/${ev.data.slug}`);
  await expect(page.getByText("e2e-room")).toHaveCount(0); // hidden until registered

  await signedInUser(page, baseURL!, "Event Goer");
  await page.goto(`/events/${ev.data.slug}`);
  await formReady(page);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Save my seat" }).click();
  await expect(page.getByText("Your place is confirmed.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('a[href="https://meet.example.com/e2e-room"]')).toBeVisible();
});
