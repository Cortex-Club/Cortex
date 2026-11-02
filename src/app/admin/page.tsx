import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/components/ui/misc";

export default async function AdminHome() {
  const v = (await getViewer())!;
  const can = (p: string) => v.perms.has(p);
  const [users, members, pending, posts, reports, problems, teams, failed, recent, upcomingEvents, eventRegistrations] = await Promise.all([
    can("user.manage") ? db.user.count() : null,
    can("user.manage") ? db.user.count({ where: { membershipStatus: "approved" } }) : null,
    can("membership.review") ? db.membershipApplication.count({ where: { status: "pending" } }) : null,
    can("blog.moderate") ? db.post.count({ where: { status: "published" } }) : null,
    can("discussion.moderate") ? db.report.count({ where: { status: "open" } }) : null,
    can("problem.approve") ? db.problem.count({ where: { approval: "pending" } }) : null,
    can("team.moderate") ? db.team.count({ where: { status: { not: "archived" } } }) : null,
    can("settings.manage") ? db.emailOutbox.count({ where: { status: "failed" } }) : null,
    can("audit.view") ? db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }) : [],
    can("event.manage") ? db.event.count({ where: { published: true, archived: false, startsAt: { gte: new Date() } } }) : null,
    can("event.registrations.view") ? db.eventRegistration.count({ where: { status: "confirmed", event: { archived: false } } }) : null,
  ]);
  const stat = (label: string, n: number | null, href: string, alert = false) =>
    n === null ? null : (
      <Link key={label} href={href} className={`stat ${alert && n > 0 ? "alert-stat" : ""}`}>
        <b>{n}</b>
        <span>{label}</span>
      </Link>
    );
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Administration</h1>
      <div className="grid c4">
        {stat("Pending applications", pending, "/admin/applications", true)}
        {stat("Open reports", reports, "/admin/moderation", true)}
        {stat("Challenges awaiting approval", problems, "/admin/problems", true)}
        {stat("Failed emails", failed, "/admin/settings", true)}
        {stat("Learners", users, "/admin/users")}
        {stat("Community members", members, "/admin/users")}
        {stat("Published articles", posts, "/admin/moderation")}
        {stat("Active teams", teams, "/admin/teams")}
        {stat("Upcoming events", upcomingEvents, "/admin/events")}
        {stat("Confirmed event registrations", eventRegistrations, "/admin/events")}
      </div>
      {recent.length > 0 && (
        <section>
          <h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }} className="muted">Recent administrative actions</h2>
          <div className="table-wrap"><table className="table"><tbody>
            {recent.map((r) => <tr key={r.id}><td className="mono">{r.action}</td><td className="muted">{r.targetType ?? ""} {r.targetId?.slice(0, 8) ?? ""}</td><td className="muted">{fmtDate(r.createdAt)}</td></tr>)}
          </tbody></table></div>
          <p className="small"><Link href="/admin/audit" className="link">Full audit log →</Link></p>
        </section>
      )}
    </div>
  );
}
