import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { AppShell } from "@/components/app/app-shell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard");
  return (
    <AppShell label="Your account" items={[
      { group: "Workspace" },
      { href: "/dashboard", label: "Dashboard" },
      v.isMember || v.perms.has("blog.create") ? { href: "/dashboard/articles", label: "My articles" } : null,
      v.isMember ? { href: "/dashboard/teams", label: "My teams" } : null,
      v.slug ? { href: `/members/${v.slug}`, label: "Public profile" } : null,
      { group: "Settings" },
      { href: "/dashboard/settings/profile", label: "Profile" },
      { href: "/dashboard/settings/account", label: "Account & security" },
      { href: "/dashboard/settings/notifications", label: "Notifications" },
      { href: "/dashboard/settings/privacy", label: "Privacy" },
      { href: "/dashboard/settings/connections", label: "Connected accounts" },
      { href: "/dashboard/settings/data", label: "Your data" },
      { group: "Responsibilities" },
      v.isLead ? { href: "/lead", label: "Division lead" } : null,
      hasAdminAccess(v) ? { href: "/admin", label: "Administration" } : null,
    ]}>
      {children}
    </AppShell>
  );
}
