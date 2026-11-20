import { redirect } from "next/navigation";

// Settings is split into pages; old links (and emails) land on the first one. A sign-in-provider result still
// reaches the Connected accounts page.
export default async function SettingsIndex({ searchParams }: { searchParams: Promise<{ oauth_error?: string; oauth_linked?: string }> }) {
  const { oauth_error, oauth_linked } = await searchParams;
  if (oauth_error || oauth_linked) redirect(`/dashboard/settings/connections?${new URLSearchParams(oauth_error ? { oauth_error } : { oauth_linked: oauth_linked! })}`);
  redirect("/dashboard/settings/profile");
}
