import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { AdminNav, type NavItem } from "./admin-nav";

export const metadata: Metadata = { title: { default: "Administration", template: "%s · Admin · CORTEX" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/admin");
  if (!hasAdminAccess(v)) notFound();
  const [apps, reports, problems, me] = await Promise.all([
    v.perms.has("membership.review") ? db.membershipApplication.count({ where: { status: "pending" } }) : 0,
    v.perms.has("discussion.moderate") ? db.report.count({ where: { status: "open" } }) : 0,
    v.perms.has("problem.approve") ? db.problem.count({ where: { approval: "pending" } }) : 0,
    db.user.findUnique({ where: { id: v.id }, select: { totpEnabledAt: true } }),
  ]);
  const p = (k: string) => v.perms.has(k);
  const items: (NavItem | null)[] = [
    { group: "Overview" },
    { href: "/admin", label: "Dashboard" },
    { group: "People" },
    p("membership.review") ? { href: "/admin/applications", label: "Applications", count: apps } : null,
    p("user.manage") ? { href: "/admin/users", label: "Users & roles" } : null,
    p("event.manage") || p("event.registrations.view") ? { href: "/admin/events", label: p("event.manage") ? "Events & registrations" : "Event registrations" } : null,
    { group: "Content" },
    p("blog.moderate") || p("discussion.moderate") ? { href: "/admin/moderation", label: "Moderation", count: reports } : null,
    p("taxonomy.manage") ? { href: "/admin/taxonomy", label: "Categories & tags" } : null,
    p("resource.curate") ? { href: "/admin/research", label: "Research Radar" } : null,
    p("roadmap.manage") ? { href: "/learn/manage", label: "Roadmaps ↗" } : null,
    p("problem.approve") ? { href: "/admin/problems", label: "Problem Lab", count: problems } : null,
    p("team.moderate") ? { href: "/admin/teams", label: "Teams & projects" } : null,
    { group: "Website" },
    p("site.manage") ? { href: "/admin/website", label: "Homepage & divisions" } : null,
    p("site.manage") ? { href: "/admin/chapters", label: "Chapters & batches" } : null,
    p("site.manage") ? { href: "/admin/leadership", label: "Team page" } : null,
    p("site.manage") ? { href: "/admin/announcements", label: "Announcements" } : null,
    p("site.manage") ? { href: "/admin/media", label: "Media" } : null,
    { group: "System" },
    p("settings.manage") ? { href: "/admin/settings", label: "Platform settings" } : null,
    p("settings.manage") ? { href: "/admin/emails", label: "Email outbox" } : null,
    p("audit.view") ? { href: "/admin/audit", label: "Audit log" } : null,
  ];
  // Drop empty groups
  const nav: NavItem[] = [];
  items.forEach((it, i) => {
    if (!it) return;
    if ("group" in it) {
      const hasChild = items.slice(i + 1).findIndex((n) => n && "group" in n);
      const slice = items.slice(i + 1, hasChild === -1 ? undefined : i + 1 + hasChild);
      if (!slice.some(Boolean)) return;
    }
    nav.push(it);
  });
  return (
    <div className="container admin-shell" data-scene="quiet">
      <AdminNav items={nav} />
      <div style={{ minWidth: 0 }}>
        {!me?.totpEnabledAt && (
          <p className="alert" role="status">
            This account can change the whole site. Protect it with two-factor login: <Link href="/dashboard/settings#s-2fa" className="link">turn it on in Settings →</Link>
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
