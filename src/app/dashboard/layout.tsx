import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { AppShell } from "@/components/app/app-shell";
import { SETTINGS_PAGES } from "./settings/shared";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard");
  return (
    <AppShell label="Your account" tabs={{ "/dashboard": "Home", "/dashboard/articles": "Articles", "/dashboard/teams": "Teams", "/dashboard/settings": "Settings" }} items={[
      { group: "Workspace" },
      { href: "/dashboard", label: "Dashboard" },
      v.isMember || v.perms.has("blog.create") ? { href: "/dashboard/articles", label: "My articles" } : null,
      v.isMember ? { href: "/dashboard/teams", label: "My teams" } : null,
      v.slug ? { href: `/members/${v.slug}`, label: "Public profile" } : null,
      { group: "Settings" },
      { href: "/dashboard/settings", label: "All settings" }, // phones only; desktop lists the pages below
      ...SETTINGS_PAGES.map(({ href, label }) => ({ href, label })),
      { group: "Responsibilities" },
      v.isLead ? { href: "/lead", label: "Division lead" } : null,
      hasAdminAccess(v) ? { href: "/admin", label: "Administration" } : null,
    ]}>
      {children}
    </AppShell>
  );
}
