import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { AppShell } from "@/components/app/app-shell";
import type { NavItem } from "@/components/app/sidebar";

export const metadata: Metadata = { title: { default: "Administration", template: "%s · Admin · CORTEX" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/admin");
  if (!hasAdminAccess(v)) notFound();
  const [apps, reports] = await Promise.all([
    v.perms.has("membership.review") ? db.membershipApplication.count({ where: { status: "pending" } }) : 0,
    v.perms.has("discussion.moderate") ? db.report.count({ where: { status: "open" } }) : 0,
  ]);
  const p = (k: string) => v.perms.has(k);
  const items: (NavItem | null)[] = [
    { group: "Overview" },
    { href: "/admin", label: "Dashboard" },
    { group: "People" },
    p("membership.review") ? { href: "/admin/applications", label: "Applications", count: apps } : null,
    p("settings.manage") ? { href: "/admin/join-form", label: "Join form" } : null,
    p("user.manage") ? { href: "/admin/users", label: "Users & roles" } : null,
    p("event.manage") || p("event.registrations.view") ? { href: "/admin/events", label: p("event.manage") ? "Events & registrations" : "Event registrations" } : null,
    { group: "Content" },
    p("blog.moderate") || p("discussion.moderate") ? { href: "/admin/moderation", label: "Moderation", count: reports } : null,
    p("taxonomy.manage") ? { href: "/admin/taxonomy", label: "Categories & tags" } : null,
    p("resource.curate") ? { href: "/admin/research", label: "Research Radar" } : null,
    p("roadmap.manage") ? { href: "/learn/manage", label: "Roadmaps" } : null,
    p("team.moderate") ? { href: "/admin/teams", label: "Teams & projects" } : null,
    { group: "Website" },
    p("site.manage") ? { href: "/admin/website", label: "Homepage & divisions" } : null,
    p("site.manage") ? { href: "/admin/chapters", label: "Chapters & batches" } : null,
    p("site.manage") ? { href: "/admin/leadership", label: "Team page" } : null,
    p("site.manage") ? { href: "/admin/announcements", label: "Announcements" } : null,
    p("site.manage") ? { href: "/admin/media", label: "Media" } : null,
    { group: "System" },
    p("settings.manage") ? { href: "/admin/settings", label: "Platform settings" } : null,
    v.roles.includes("admin") ? { href: "/admin/emails", label: "Email" } : null, // Administrators only, not custom roles
    p("audit.view") ? { href: "/admin/audit", label: "Audit log" } : null,
    { group: "You" },
    { href: "/dashboard", label: "Your dashboard" },
  ];
  return (
    <AppShell items={items} label="Administration" className="admin-shell"
      tabs={{ "/admin": "Overview", "/admin/applications": "Applications", "/admin/users": "Users", "/admin/moderation": "Moderation" }}>
      <div data-scene="quiet">
        {children}
      </div>
    </AppShell>
  );
}
