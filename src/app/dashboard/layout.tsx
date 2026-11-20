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
      v.slug ? { href: `/members/${v.slug}`, label: "Public profile" } : null,
      v.perms.has("blog.create") ? { href: "/insights/write", label: "Write an article" } : null,
      { group: "Settings" },
      { href: "/dashboard/settings#s-profile", label: "Profile" },
      { href: "/dashboard/settings#s-contact", label: "Contact & privacy" },
      { href: "/dashboard/settings#s-mail", label: "Notifications" },
      { href: "/dashboard/settings#s-oauth", label: "Connected accounts" },
      { href: "/dashboard/settings#s-pw", label: "Password" },
      { href: "/dashboard/settings#s-2fa", label: "Two-factor login" },
      { href: "/dashboard/settings#s-sessions", label: "Signed-in devices" },
      { href: "/dashboard/settings#s-data", label: "Your data" },
      { group: "Responsibilities" },
      v.isLead ? { href: "/lead", label: "Division lead" } : null,
      hasAdminAccess(v) ? { href: "/admin", label: "Administration" } : null,
    ]}>
      {children}
    </AppShell>
  );
}
