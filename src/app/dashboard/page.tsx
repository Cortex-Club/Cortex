import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { STAGE_LABEL, roleLabel } from "@/lib/constants";
import { profileCompletion } from "@/server/profiles";
import { getSetting } from "@/server/site";
import { fmtDate, Avatar } from "@/components/ui/misc";
import { hasAdminAccess } from "@/lib/access";
import { adminTiles } from "@/server/admin-stats";
import { Notice, Panel, Ring, StatTiles } from "@/components/dashboard/parts";
import { EnvelopeSimple, Hourglass, Sparkle, UsersThree } from "@phosphor-icons/react/ssr";
import { RoleBadge } from "@/components/ui/role-badge";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard");

  const member = v.isMember;
  const [profile, myComments, bookmarks, saves, progressCount, savedProblems, eventRegistrations, invitations, join] = await Promise.all([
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
    db.problemSave.findMany({ where: { userId: v.id }, include: { problem: { select: { title: true, slug: true, stage: true } } }, orderBy: { createdAt: "desc" }, take: 5 }),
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
          <h1>Hello, {first}</h1>
          <div className="dash-meta">
            <span className="mono">@{profile.slug}</span>
            {titles.map((t) => <RoleBadge key={t} tier="lead">{t}</RoleBadge>)}
            <RoleBadge tier={member ? "member" : "learner"}>{member ? "Community member" : "Learner"}</RoleBadge>
            {divisionName && <span className="chip">{divisionName}</span>}
          </div>
        </div>
        <div className="row dash-hero-actions">
          <Link href={`/members/${profile.slug}`} className="btn sm">View profile</Link>
        </div>
      </header>

      <div className="dash-notices">
        {!v.emailVerified && (
          <Notice tone="warn" icon={<EnvelopeSimple size={20} />} title="Verify your email" action={{ href: "/verify-email", label: "Resend the link", primary: true }}>
            Verification unlocks posting, saving and applying for membership.
          </Notice>
        )}
        {(!profile.onboardedAt || comp.percent < 70) && (
          <Notice icon={<Ring percent={comp.percent} />} title="Finish your profile" action={{ href: profile.onboardedAt ? "/dashboard/settings/profile" : "/welcome", label: "Complete profile" }}>
            {comp.missing.length ? `Still missing: ${comp.missing.slice(0, 3).join(", ").toLowerCase()}.` : "Add a few details so people can find you."}
          </Notice>
        )}
        {invitations > 0 && (
          <Notice icon={<UsersThree size={20} />} title={`${invitations} team ${invitations === 1 ? "request" : "requests"} waiting`} action={{ href: "/dashboard/teams", label: "Review", primary: true }}>
            Invitations and join requests need your answer.
          </Notice>
        )}
        {membershipNotice}
      </div>

      <StatTiles tiles={[
        { label: "Roadmaps saved", n: saves.length, href: "/learn", urgent: false },
        { label: "Topics completed", n: progressCount.length, href: "/learn", urgent: false },
        { label: "Upcoming events", n: eventRegistrations.length, href: "/events", urgent: false },
        { label: "Saved items", n: bookmarks.length + savedProblems.length, href: "#saved", urgent: false },
      ]} />

      {(tiles.length > 0 || v.isLead) && (
        <Panel id="resp" title="Your responsibilities" action={tiles.length > 0 ? <Link href="/admin" className="link small">Administration →</Link> : <Link href="/lead" className="link small">Your division →</Link>}>
          <StatTiles tiles={tiles} />
          {v.isLead && tiles.length > 0 && <p className="small muted">You also lead a division. <Link href="/lead" className="link">Manage it →</Link></p>}
          {v.isLead && tiles.length === 0 && <p className="small muted">You lead a division: members, applications and its page.</p>}
        </Panel>
      )}

      <div className="dash-grid">
        <Panel id="la" title="Continue learning" action={<Link href="/learn" className="link small">Learning Hub →</Link>}>
          {saves.length === 0 ? <p className="small muted">No saved roadmaps yet. <Link href="/learn" className="link">Pick one to start</Link>.</p> : (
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
        </Panel>

        <Panel id="ev" title="Upcoming events" action={<Link href="/events" className="link small">All events →</Link>}>
          {eventRegistrations.length ? (
            <ul className="list-rows">
              {eventRegistrations.map((r) => (
                <li key={r.id} className="list-row">
                  <div><Link className="link" href={`/events/${r.event.slug}`}>{r.event.title}</Link><div className="small muted">{new Intl.DateTimeFormat("en-IN", { timeZone: r.event.timezone, dateStyle: "medium", timeStyle: "short" }).format(r.event.startsAt)} · {r.code}</div></div>
                  <span className={`chip ${r.status === "confirmed" ? "on" : ""}`}>{r.status}</span>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">Nothing coming up. <Link href="/events" className="link">Browse events</Link>.</p>}
        </Panel>

        <Panel id="qa" title="Recent activity" action={<Link href="/insights" className="link small">Insights →</Link>}>
          {myComments.length === 0 ? <p className="small muted">You have not joined a discussion yet. Open an <Link href="/insights" className="link">article</Link> and ask a question.</p> : (
            <ul className="list-rows">
              {myComments.map((c) => (
                <li key={c.id} className="list-row stacked">
                  <span className="small"><span className="kind-tag">{c.kind === "followup" ? "Follow-up" : c.kind}</span> on <Link href={`/insights/${c.post.slug}#c-${c.id}`} className="link">{c.post.title}</Link></span>
                  <span className="small muted">{c.body.slice(0, 120)}{c.body.length > 120 ? "…" : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="saved" title="Saved" action={<Link href="/research" className="link small">Research Radar →</Link>}>
          {bookmarks.length + savedProblems.length === 0 ? <p className="small muted">Nothing saved yet. Save papers from the <Link href="/research" className="link">Radar</Link> or challenges from the <Link href="/problems" className="link">Problem Lab</Link>.</p> : (
            <ul className="list-rows">
              {bookmarks.map((b) => <li key={b.resourceId} className="list-row"><a href={b.resource.url} target="_blank" rel="noopener noreferrer" className="link">{b.resource.title} ↗</a><span className="small muted">Research</span></li>)}
              {savedProblems.map((b) => <li key={b.problemId} className="list-row"><Link href={`/problems/${b.problem.slug}`} className="link">{b.problem.title}</Link><span className="small muted">{STAGE_LABEL[b.problem.stage]}</span></li>)}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
