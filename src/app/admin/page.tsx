import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/constants";
import { adminTiles } from "@/server/admin-stats";
import { fmtDate } from "@/components/ui/misc";
import { KeyNumbers, NeedsYou, needsFromTiles } from "@/components/dashboard/parts";

// The audit log in words: "created an account", not "auth.register".
const VERB: Record<string, string> = {
  "auth.register": "created an account", "auth.2fa_enable": "turned on two-factor login", "auth.2fa_disable": "turned off two-factor login",
  "auth.2fa_recovery_codes": "made new recovery codes", "auth.oauth_link": "connected a Google/GitHub account", "auth.oauth_unlink": "disconnected a Google/GitHub account",
  "account.delete": "deleted their account", "account.export": "downloaded their data", "membership.approve": "approved a membership application",
  "membership.reject": "declined a membership application", "membership.manual_add": "added a Community member", "membership.revoke": "removed a Community membership",
  "event.create": "created an event", "event.update": "edited an event", "event.archive": "archived an event", "event.registration.cancel": "cancelled a registration",
  "announcement.create": "posted an announcement", "announcement.update": "edited an announcement", "announcement.delete": "deleted an announcement",
  "site.update": "changed the homepage", "division.create": "added a division", "division.update": "edited a division", "division.delete": "deleted a division",
  "leadership.change": "changed the team page", "leadership.vacate": "vacated a team seat", "media.upload": "uploaded an image",
  "post.feature": "featured an article", "post.remove": "removed an article", "post.restore": "restored an article", "report.resolve": "resolved a report",
  "resource.create": "added a Research Radar entry", "resource.update": "edited a Research Radar entry", "resource.delete": "deleted a Research Radar entry",
  "role.create": "created a role", "role.update": "changed a role", "role.delete": "deleted a role", "user.2fa_reset": "reset someone's two-factor login",
  "user.verify_email": "verified someone's email",
  "user.profile_edit": "edited a member's profile", "roadmap.create": "created a roadmap", "problem.stage": "moved a Problem Lab challenge",
  "submission.review": "reviewed a submission", "team.moderate": "moderated a team", "taxonomy.change": "changed categories and tags",
  "chapter.create": "added a chapter", "chapter.update": "edited a chapter", "chapter.member.add": "added a chapter member", "chapter.member.remove": "removed a chapter member",
  "application_field.change": "changed the join form",
};
const verb = (a: string) => VERB[a] ?? a.replace(/[._]/g, " ");
const ago = (d: Date) => {
  const m = Math.round((Date.now() - d.getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 24 * 60 ? `${Math.round(m / 60)} h ago` : fmtDate(d);
};

export default async function AdminHome() {
  const v = await getViewer(); // the layout checks too, but it renders alongside this page, not before it
  if (!v) redirect("/login?next=/admin");
  if (!hasAdminAccess(v)) notFound();
  const [tiles, recent, me] = await Promise.all([
    adminTiles(v),
    v.perms.has("audit.view") ? db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }) : Promise.resolve([]),
    db.user.findUnique({ where: { id: v.id }, select: { totpEnabledAt: true } }),
  ]);
  const actorIds = [...new Set(recent.map((r) => r.actorId).filter((x): x is string => !!x))];
  const actors = new Map((actorIds.length ? await db.profile.findMany({ where: { userId: { in: actorIds } }, select: { userId: true, displayName: true, slug: true } }) : []).map((p) => [p.userId, p]));
  const titles = v.roles.filter((r) => r !== "user" && ROLE_LABEL[r]).map((r) => ROLE_LABEL[r]);
  const needs = [
    ...needsFromTiles(tiles),
    ...(!me?.totpEnabledAt ? [{ text: "Turn on two-factor login: this account can change the whole site", href: "/dashboard/settings/account" }] : []),
  ];
  return (
    <div className="stack admin-home">
      <header className="app-head">
        <h1>Overview</h1>
        <p>{titles.length ? titles.join(" · ") : "Officer"}{needs.length ? "" : " · Nothing is waiting on you."}</p>
      </header>
      <NeedsYou items={needs} />
      <KeyNumbers tiles={tiles.filter((t) => !t.urgent)} />
      {recent.length > 0 && (
        <section className="activity" aria-labelledby="act-h">
          <div className="activity-head"><h2 id="act-h">Recent activity</h2><Link href="/admin/audit" className="link small">Full audit log →</Link></div>
          <ol>
            {recent.map((r) => {
              const who = r.actorId ? actors.get(r.actorId) : null;
              return (
                <li key={r.id}>
                  <span>{who ? <Link href={`/members/${who.slug}`} className="link">{who.displayName}</Link> : <b>Someone</b>} {verb(r.action)}</span>
                  <time dateTime={r.createdAt.toISOString()}>{ago(r.createdAt)}</time>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
