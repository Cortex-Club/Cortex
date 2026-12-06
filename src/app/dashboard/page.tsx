import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { roleLabel } from "@/lib/constants";
import { profileCompletion } from "@/server/profiles";
import { getSetting } from "@/server/site";
import { fmtDate, Avatar } from "@/components/ui/misc";
import { hasAdminAccess } from "@/lib/access";
import { adminTiles } from "@/server/admin-stats";
import { Notice, Panel, NeedsYou, needsFromTiles, type Need } from "@/components/dashboard/parts";
import { Article, BookmarkSimple, CalendarBlank, ChatCircleText, Flask, Hourglass, IdentificationCard, Path, Sparkle, UsersThree } from "@phosphor-icons/react/ssr";
import { RoleBadge, VerifiedTick } from "@/components/ui/role-badge";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard");

  const member = v.isMember;
  const [profile, myComments, bookmarks, saves, progressCount, eventRegistrations, invitations, join] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { userId: v.id } }),
    db.comment.findMany({ where: { authorId: v.id, status: { not: "removed" } }, orderBy: { createdAt: "desc" }, take: 4, include: { post: { select: { title: true, slug: true } } } }),
    db.resourceBookmark.findMany({ where: { userId: v.id }, orderBy: { createdAt: "desc" }, take: 5, include: { resource: true } }),
    db.roadmapSave.findMany({
      where: { userId: v.id },
      orderBy: { updatedAt: "desc" },
      take: 4,
      select: {
        roadmapId: true,
        goal: true,
        targetDate: true,
        roadmap: { select: { title: true, slug: true, stages: { where: { archivedAt: null }, select: { topics: { where: { archivedAt: null }, select: { id: true } } } } } },
      },
    }),
    db.topicProgress.findMany({ where: { userId: v.id, topic: { archivedAt: null } }, select: { topic: { select: { stage: { select: { roadmapId: true } } } } } }),
    db.eventRegistration.findMany({ where: { userId: v.id, status: { not: "cancelled" }, event: { startsAt: { gte: new Date() } } }, orderBy: { event: { startsAt: "asc" } }, take: 5, include: { event: { select: { title: true, slug: true, startsAt: true, timezone: true } } } }),
    member ? db.teamRequest.count({ where: { status: "pending", OR: [{ userId: v.id, type: "invite" }, { team: { members: { some: { userId: v.id, role: "lead" } } }, type: "request" }] } }) : Promise.resolve(0),
    member ? Promise.resolve(null) : getSetting("join"),
  ]);
  const comp = profileCompletion(profile);
  const doneBy = new Map<string, number>();
  progressCount.forEach((p) => doneBy.set(p.topic.stage.roadmapId, (doneBy.get(p.topic.stage.roadmapId) ?? 0) + 1));

  const [tiles, divisionName] = await Promise.all([
    hasAdminAccess(v) ? adminTiles(v) : Promise.resolve([]),
    profile.divisionId ? db.division.findUnique({ where: { id: profile.divisionId }, select: { name: true } }).then((d) => d?.name ?? null) : Promise.resolve(null),
  ]);
  const titles = [...new Set(v.roles.filter((r) => !["user", "member", "associate"].includes(r)).map(roleLabel))];
  const first = v.name.split(" ")[0];
  const steps = ["Learner", "Applied", "Audition", "Member"];

  // Everything waiting on this person, as sentences: their own to-dos first, then the work their office holds.
  const needs: Need[] = [
    ...(!v.emailVerified ? [{ text: "Verify your email to post, save and apply for membership", href: "/verify-email" }] : []),
    ...(!profile.onboardedAt || comp.percent < 70 ? [{ text: `Finish your profile (${comp.percent}%)${comp.missing.length ? `: ${comp.missing.slice(0, 2).join(" and ").toLowerCase()}` : ""}`, href: profile.onboardedAt ? "/dashboard/settings/profile" : "/welcome" }] : []),
    ...(invitations > 0 ? [{ text: `${invitations} team ${invitations === 1 ? "request is" : "requests are"} waiting for your answer`, href: "/dashboard/teams" }] : []),
    ...needsFromTiles(tiles),
  ];
  // The home grid: one icon tile per place, with this person's own count when there is one.
  const apps = [
    { href: "/learn", label: "Learn", sub: saves.length ? `${saves.length} saved` : "Roadmaps", Icon: Path },
    { href: "/events", label: "Events", sub: eventRegistrations.length ? `${eventRegistrations.length} ahead` : "What's on", Icon: CalendarBlank },
    { href: "/articles", label: "Articles", sub: "Read & ask", Icon: Article },
    { href: "/teams", label: "Teams", sub: invitations ? `${invitations} waiting` : "Projects", Icon: UsersThree },
    { href: "/research", label: "Research", sub: bookmarks.length ? `${bookmarks.length} saved` : "Radar", Icon: Flask },
    { href: `/members/${profile.slug}`, label: "Profile", sub: "Public page", Icon: IdentificationCard },
  ];

  // Where this person stands with Community membership (nothing once they are a member).
  const membershipNotice = !v.emailVerified || member ? null : v.membership === "pending" ? (
    <Notice icon={<Hourglass size={20} />} title="Your application is in review" track={{ steps, at: 1 }} action={{ href: "/join", label: "What happens next" }}>
      CORTEX will email you about audition arrangements and the outcome.
    </Notice>
  ) : join?.applicationsOpen ? (
    <Notice icon={<Sparkle size={20} />} title="Auditions are open" track={{ steps, at: 0 }} action={{ href: "/join", label: "Apply now", primary: true }}>
      Apply for this round to be considered for Community membership.
    </Notice>
  ) : (
    <Notice icon={<UsersThree size={20} />} title="Community membership" track={{ steps, at: 0 }} action={{ href: "/join", label: "How selection works" }}>
      {v.membership === "rejected" ? "Your last application was not selected. " : ""}Applications are closed for now. A new round opens when a session ends or a Community position frees up.
    </Notice>
  );

  return (
    <div className="dash">
      <header className="dash-hero">
        <Avatar name={v.name} src={profile.avatarUrl} size="lg" />
        <div className="dash-hero-copy">
          <h1 style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><span>Hello, {first}</span>{member && <VerifiedTick size={20} />}</h1>
          <div className="dash-meta">
            <span className="mono">@{profile.slug}</span>
            {titles.map((t) => <RoleBadge key={t} tier="lead">{t}</RoleBadge>)}
            {!member && <RoleBadge tier="learner">Learner</RoleBadge>}
            {divisionName && <span className="chip">{divisionName}</span>}
          </div>
        </div>
      </header>

      <NeedsYou items={needs} />
      {membershipNotice && <div className="dash-notices">{membershipNotice}</div>}
      {v.isLead && <p className="small muted">You lead a division. <Link href="/lead" className="link">Manage it →</Link></p>}

      <nav className="dash-apps" aria-labelledby="apps-h">
        <h2 id="apps-h" className="needs-h dash-apps-h">Quick access</h2>
        {apps.map(({ href, label, sub, Icon }, i) => (
          <Link key={href} href={href} className="dash-app" style={{ ["--i" as string]: i }}>
            <span className="dash-ico" aria-hidden="true"><Icon size={22} /></span>
            <b>{label}</b>
            <small>{sub}</small>
          </Link>
        ))}
      </nav>

      {/* Only sections with something in them; the tiles above are the way in when they are empty. */}
      <div className="dash-grid">
        {saves.length > 0 && <Panel id="la" title="Continue learning" icon={<Path size={18} />} action={<Link href="/learn" className="link small">Learning Hub →</Link>}>
          {(
            <ul className="list-rows">
              {saves.map((s) => {
                const total = s.roadmap.stages.reduce((n, st) => n + st.topics.length, 0);
                const done = doneBy.get(s.roadmapId) ?? 0;
                const pct = total ? Math.round((done / total) * 100) : 0;
                return (
                  <li key={s.roadmapId} className="list-row stacked">
                    <div className="row between"><Link href={`/learn/${s.roadmap.slug}`} className="link">{s.roadmap.title}</Link><span className="small mono">{pct}%</span></div>
                    <div className="progress"><i style={{ width: `${pct}%` }} /></div>
                    <span className="small muted">{done}/{total} topics{s.goal ? ` · Goal: ${s.goal}` : ""}{s.targetDate ? ` · by ${fmtDate(s.targetDate)}` : ""}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>}

        {eventRegistrations.length > 0 && <Panel id="ev" title="Upcoming events" icon={<CalendarBlank size={18} />} action={<Link href="/events" className="link small">All events →</Link>}>
          {(
            <ul className="list-rows">
              {eventRegistrations.map((r) => (
                <li key={r.id} className="list-row">
                  <div><Link className="link" href={`/events/${r.event.slug}`}>{r.event.title}</Link><div className="small muted">{new Intl.DateTimeFormat("en-IN", { timeZone: r.event.timezone, dateStyle: "medium", timeStyle: "short" }).format(r.event.startsAt)} · {r.code}</div></div>
                  <span className={`chip ${r.status === "confirmed" ? "on" : ""}`}>{r.status}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>}

        {myComments.length > 0 && <Panel id="qa" title="Recent activity" icon={<ChatCircleText size={18} />} action={<Link href="/articles" className="link small">Articles →</Link>}>
          {(
            <ul className="list-rows">
              {myComments.map((c) => (
                <li key={c.id} className="list-row stacked">
                  <span className="small"><span className="kind-tag">{c.kind === "followup" ? "Follow-up" : c.kind}</span> on <Link href={`/articles/${c.post.slug}#c-${c.id}`} className="link">{c.post.title}</Link></span>
                  <span className="small muted">{c.body.slice(0, 120)}{c.body.length > 120 ? "…" : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>}

        {bookmarks.length > 0 && <Panel id="saved" title="Saved" icon={<BookmarkSimple size={18} />} action={<Link href="/research" className="link small">Research Radar →</Link>}>
          {(
            <ul className="list-rows">
              {bookmarks.map((b) => <li key={b.resourceId} className="list-row"><a href={b.resource.url} target="_blank" rel="noopener noreferrer" className="link">{b.resource.title} ↗</a><span className="small muted">Research</span></li>)}
            </ul>
          )}
        </Panel>}
      </div>
    </div>
  );
}
