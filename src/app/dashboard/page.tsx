import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABEL, STAGE_LABEL } from "@/lib/constants";
import { profileCompletion } from "@/server/profiles";
import { getSetting } from "@/server/site";
import { Act } from "@/components/ui/act";
import { fmtDate } from "@/components/ui/misc";
import { Avatar } from "@/components/ui/misc";
import { hasAdminAccess } from "@/lib/access";
import { adminTiles } from "@/server/admin-stats";
import { Notice, Panel, Ring, StatTiles } from "@/components/dashboard/parts";
import { EnvelopeSimple, Hourglass, ShieldCheck, Sparkle, UsersThree } from "@phosphor-icons/react/ssr";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const MEMBERSHIP_LABEL: Record<string, string> = { none: "Not applied", pending: "Pending review", approved: "Approved", rejected: "Not approved" };

export default async function Dashboard() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard");

  const member = v.isMember;
  const [profile, myComments, bookmarks, saves, progressCount, app, posts, problems, teams, requests, interests, savedProblems, eventRegistrations, join] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { userId: v.id } }),
    db.comment.findMany({ where: { authorId: v.id, status: { not: "removed" } }, orderBy: { createdAt: "desc" }, take: 5, include: { post: { select: { title: true, slug: true } } } }),
    db.resourceBookmark.findMany({ where: { userId: v.id }, orderBy: { createdAt: "desc" }, take: 6, include: { resource: true } }),
    db.roadmapSave.findMany({
      where: { userId: v.id },
      orderBy: { updatedAt: "desc" },
      take: 4,
      select: {
        roadmapId: true,
        goal: true,
        targetDate: true,
        roadmap: {
          select: {
            title: true,
            slug: true,
            stages: { where: { archivedAt: null }, select: { topics: { where: { archivedAt: null }, select: { id: true } } } },
          },
        },
      },
    }),
    db.topicProgress.findMany({ where: { userId: v.id, topic: { archivedAt: null } }, select: { topic: { select: { stage: { select: { roadmapId: true } } } } } }),
    db.membershipApplication.findFirst({ where: { userId: v.id }, orderBy: { createdAt: "desc" } }),
    member || v.perms.has("blog.create") ? db.post.findMany({ where: { authorId: v.id }, orderBy: { updatedAt: "desc" }, select: { id: true, slug: true, title: true, status: true, viewCount: true, _count: { select: { comments: true } } } }) : Promise.resolve([]),
    member ? db.problem.findMany({ where: { suggestedById: v.id }, orderBy: { createdAt: "desc" }, select: { id: true, slug: true, title: true, approval: true } }) : Promise.resolve([]),
    member ? db.teamMember.findMany({ where: { userId: v.id }, include: { team: { include: { _count: { select: { members: true } } } } } }) : Promise.resolve([]),
    member ? db.teamRequest.findMany({ where: { status: "pending", OR: [{ userId: v.id }, { team: { members: { some: { userId: v.id, role: "lead" } } }, type: "request" }] }, include: { team: { select: { name: true, slug: true } }, user: { select: { profile: { select: { displayName: true } } } } } }) : Promise.resolve([]),
    member ? db.problemInterest.findMany({ where: { userId: v.id }, include: { problem: { select: { title: true, slug: true, stage: true } } }, orderBy: { createdAt: "desc" }, take: 6 }) : Promise.resolve([]),
    db.problemSave.findMany({ where: { userId: v.id }, include: { problem: { select: { title: true, slug: true, stage: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.eventRegistration.findMany({ where: { userId: v.id, status: { not: "cancelled" } }, orderBy: { createdAt: "desc" }, take: 8, include: { event: { select: { title: true, slug: true, startsAt: true, timezone: true } } } }),
    member ? Promise.resolve(null) : getSetting("join"),
  ]);
  const comp = profileCompletion(profile);
  const doneBy = new Map<string, number>();
  progressCount.forEach((p) => doneBy.set(p.topic.stage.roadmapId, (doneBy.get(p.topic.stage.roadmapId) ?? 0) + 1));
  const drafts = posts.filter((p) => p.status === "draft");
  const published = posts.filter((p) => p.status === "published");
  const invitations = requests.filter((r) => r.type === "invite" && r.userId === v.id);
  const incoming = requests.filter((r) => r.type === "request" && r.userId !== v.id);
  const outgoing = requests.filter((r) => r.type === "request" && r.userId === v.id);

  const [tiles, divisionName] = await Promise.all([
    hasAdminAccess(v) ? adminTiles(v) : Promise.resolve([]),
    profile.divisionId ? db.division.findUnique({ where: { id: profile.divisionId }, select: { name: true } }).then((d) => d?.name ?? null) : Promise.resolve(null),
  ]);
  const authority = tiles.length > 0 || v.isLead;
  const titles = [...new Set(v.roles.filter((r) => !["user", "member", "associate"].includes(r)).map((r) => ROLE_LABEL[r] ?? r))];
  const savedCount = bookmarks.length + savedProblems.length;
  const upcoming = eventRegistrations.filter((r) => r.event.startsAt >= new Date());
  const first = v.name.split(" ")[0];
  const steps = ["Learner", "Applied", "Audition", "Member"];

  // One status card for where this person stands with Community membership.
  const membershipNotice = !v.emailVerified || member ? null : v.membership === "pending" ? (
    <Notice icon={<Hourglass size={22} />} title="Your application is in review" track={{ steps, at: 1 }} action={{ href: "/join", label: "What happens next" }}>
      CORTEX will email you about audition arrangements and the outcome.
    </Notice>
  ) : join?.applicationsOpen ? (
    <Notice icon={<Sparkle size={22} />} title="Auditions are open" track={{ steps, at: 0 }} action={{ href: "/join", label: "Apply now", primary: true }}>
      Apply for this round to be considered for Community membership.
    </Notice>
  ) : (
    <Notice icon={<UsersThree size={22} />} title="Community membership" track={{ steps, at: 0 }} action={{ href: "/join", label: "How selection works" }}>
      {v.membership === "rejected" ? "Your last application was not selected. " : ""}Applications are closed for now. A new round opens when a session ends or a Community position frees up.
    </Notice>
  );

  return (
    <>
      <header className="dash-hero">
        <div className="container dash-hero-inner">
          <Avatar name={v.name} src={profile.avatarUrl} size="lg" />
          <div className="dash-hero-copy">
            <p className="eyebrow">Dashboard</p>
            <h1>Hello, {first}</h1>
            <p className="mono small muted dash-handle">@{profile.slug}</p>
            <div className="chips">
              {titles.map((t) => <span key={t} className="chip title-tag">{t}</span>)}
              <span className={`chip ${member ? "solid" : ""}`}>{member ? "Community member" : "Learner"}</span>
              {divisionName && <span className="chip">{divisionName}</span>}
            </div>
          </div>
          <div className="row dash-hero-actions">
            <Link href="/dashboard/settings" className="btn sm">Edit profile</Link>
            <Link href={`/members/${profile.slug}`} className="btn sm">View profile</Link>
            {authority && <Link href={tiles.length ? "/admin" : "/lead"} className="btn sm primary">{tiles.length ? "Admin panel" : "Division lead"}</Link>}
          </div>
        </div>
      </header>

      <div className="container dash">
        <div className="dash-notices">
          {!v.emailVerified && (
            <Notice tone="warn" icon={<EnvelopeSimple size={22} />} title="Verify your email" action={{ href: "/verify-email", label: "Resend the link", primary: true }}>
              Verification unlocks posting, saving and applying for membership.
            </Notice>
          )}
          {(!profile.onboardedAt || comp.percent < 70) && (
            <Notice icon={<Ring percent={comp.percent} />} title="Finish your profile" action={{ href: profile.onboardedAt ? "/dashboard/settings" : "/welcome", label: "Complete profile" }}>
              {comp.missing.length ? `Still missing: ${comp.missing.slice(0, 3).join(", ").toLowerCase()}.` : "Add a few details so people can find you."}
            </Notice>
          )}
          {membershipNotice}
        </div>

        {authority && (
          <section className="dash-authority" aria-labelledby="resp">
            <div className="dash-panel-head">
              <h2 id="resp"><ShieldCheck size={20} aria-hidden="true" /> Your responsibilities</h2>
              {tiles.length > 0 && <Link href="/admin" className="link small">Open administration →</Link>}
            </div>
            <StatTiles tiles={tiles} />
            {v.isLead && <p className="small muted" style={{ margin: tiles.length ? "14px 0 0" : 0 }}>You lead a division. <Link href="/lead" className="link">Manage your division →</Link></p>}
          </section>
        )}

        <StatTiles tiles={[
          { label: "Roadmaps saved", n: saves.length, href: "/learn", urgent: false },
          { label: "Topics completed", n: progressCount.length, href: "/learn", urgent: false },
          { label: "Upcoming events", n: upcoming.length, href: "#my-events", urgent: false },
          { label: "Saved items", n: savedCount, href: "#sr", urgent: false },
        ]} />

        <div className="dash-grid">
          <Panel id="la" title="Learning progress" action={<Link href="/learn" className="link small">Learning Hub →</Link>}>
            {saves.length === 0 ? <p className="small muted">No saved roadmaps yet. <Link href="/learn" className="link">Pick one to start</Link>.</p> : (
              <div className="stack">
                {saves.slice(0, 4).map((s) => {
                  const total = s.roadmap.stages.reduce((n, st) => n + st.topics.length, 0);
                  const done = doneBy.get(s.roadmapId) ?? 0;
                  const pct = total ? Math.round((done / total) * 100) : 0;
                  return (
                    <div key={s.roadmapId}>
                      <div className="row between"><Link href={`/learn/${s.roadmap.slug}`} className="link">{s.roadmap.title}</Link><span className="small mono">{pct}%</span></div>
                      <div className="progress" style={{ margin: "6px 0 4px" }}><i style={{ width: `${pct}%` }} /></div>
                      <span className="small muted">{done}/{total} topics{s.goal ? ` · Goal: ${s.goal}` : ""}{s.targetDate ? ` · by ${fmtDate(s.targetDate)}` : ""}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel id="my-events" title="My events" action={<Link href="/events" className="link small">Browse events →</Link>}>
            {eventRegistrations.length ? (
              <div className="stack">
                {eventRegistrations.map((r) => (
                  <div className="row between" key={r.id}>
                    <div><Link className="link" href={`/events/${r.event.slug}`}>{r.event.title}</Link><div className="small muted">{new Intl.DateTimeFormat("en-IN", { timeZone: r.event.timezone, dateStyle: "medium", timeStyle: "short" }).format(r.event.startsAt)} · {r.code}</div></div>
                    <span className={`chip ${r.status === "confirmed" ? "on" : ""}`}>{r.status}</span>
                  </div>
                ))}
              </div>
            ) : <p className="small muted">You have no event registrations yet.</p>}
          </Panel>

          <Panel id="sr" title="Saved">
            <h4 className="dash-sub">Research</h4>
            {bookmarks.length === 0 ? <p className="small muted">Nothing saved. <Link href="/research" className="link">Browse Radar</Link></p> : <ul className="dash-list">{bookmarks.map((b) => <li key={b.resourceId}><a href={b.resource.url} target="_blank" rel="noopener noreferrer" className="link">{b.resource.title} ↗</a></li>)}</ul>}
            {savedProblems.length > 0 && (<><h4 className="dash-sub">Challenges</h4><ul className="dash-list">{savedProblems.map((b) => <li key={b.problemId}><Link href={`/problems/${b.problem.slug}`} className="link">{b.problem.title}</Link> <span className="muted">· {STAGE_LABEL[b.problem.stage]}</span></li>)}</ul></>)}
          </Panel>

          <Panel id="qa" title="My questions & replies" action={<Link href="/insights" className="link small">Insights →</Link>}>
            {myComments.length === 0 ? <p className="small muted">You have not joined a discussion yet. Open an <Link href="/insights" className="link">article</Link> and ask a question.</p> : (
              <ul className="dash-list">
                {myComments.map((c) => <li key={c.id}><span className="kind-tag">{c.kind === "followup" ? "Follow-up" : c.kind}</span> on <Link href={`/insights/${c.post.slug}#c-${c.id}`} className="link">{c.post.title}</Link><br /><span className="muted">{c.body.slice(0, 140)}{c.body.length > 140 ? "…" : ""}</span></li>)}
              </ul>
            )}
          </Panel>
        </div>

        {member && (
          <>
            <h2 className="dash-section">Member workspace</h2>
            <div className="dash-grid">
              <section className="card dash-panel" aria-labelledby="mb">
                <div className="row between"><h3 id="mb" style={{ margin: 0 }}>My blogs</h3><Link href="/insights/write" className="btn sm primary">Create blog</Link></div>
                <div className="grid c3" style={{ margin: "16px 0" }}>
                  <div className="stat"><b>{published.length}</b><span>Published</span></div>
                  <div className="stat"><b>{drafts.length}</b><span>Drafts</span></div>
                  <div className="stat"><b>{published.reduce((n, p) => n + p.viewCount, 0)}</b><span>Views</span></div>
                </div>
                {posts.length === 0 ? <p className="small muted">You have not written anything yet.</p> : (
                  <div className="table-wrap"><table className="table"><thead><tr><th>Title</th><th>Status</th><th>Views</th><th>Q&amp;A</th><th /></tr></thead><tbody>
                    {posts.slice(0, 8).map((p) => <tr key={p.id}><td>{p.status === "published" ? <Link href={`/insights/${p.slug}`} className="link">{p.title}</Link> : p.title}</td><td><span className={`chip ${p.status === "published" ? "on" : ""}`}>{p.status}</span></td><td>{p.viewCount}</td><td>{p._count.comments}</td><td>{p.status !== "removed" && <Link href={`/insights/edit/${p.id}`} className="link">Edit</Link>}</td></tr>)}
                  </tbody></table></div>
                )}
              </section>

              <section className="card dash-panel" aria-labelledby="mt">
                <div className="row between"><h3 id="mt" style={{ margin: 0 }}>My teams</h3><Link href="/teams/new" className="btn sm">Create team</Link></div>
                <div className="stack" style={{ marginTop: 14 }}>
                  {teams.length === 0 && <p className="small muted">You are not in a team yet. <Link href="/teams" className="link">Browse teams</Link></p>}
                  {teams.map((t) => <div key={t.teamId} className="small"><Link href={`/teams/${t.team.slug}`} className="link">{t.team.name}</Link> <span className="muted">· {t.role} · {t.team.status} · {t.team._count.members} members</span></div>)}
                </div>
                {(invitations.length > 0 || incoming.length > 0 || outgoing.length > 0) && (
                  <div id="teams" className="stack" style={{ marginTop: 18, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                    {invitations.map((r) => <div key={r.id} className="small"><b>Invitation:</b> {r.team.name}<div className="row" style={{ marginTop: 6 }}><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: true }} className="btn sm primary">Accept</Act><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: false }} className="btn sm">Decline</Act></div></div>)}
                    {incoming.map((r) => <div key={r.id} className="small"><b>{r.user.profile?.displayName}</b> wants to join <Link href={`/teams/${r.team.slug}`} className="link">{r.team.name}</Link><div className="row" style={{ marginTop: 6 }}><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: true }} className="btn sm primary">Accept</Act><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: false }} className="btn sm">Reject</Act></div></div>)}
                    {outgoing.map((r) => <div key={r.id} className="small muted">Request to join {r.team.name} · waiting</div>)}
                  </div>
                )}
              </section>

              <section className="card dash-panel" aria-labelledby="mc">
                <div className="row between"><h3 id="mc" style={{ margin: 0 }}>Challenges</h3><Link href="/problems/suggest" className="btn sm">Suggest</Link></div>
                <h4 className="small muted" style={{ fontSize: "0.65rem", letterSpacing: "0.18em", marginTop: 14 }}>My suggestions</h4>
                {problems.length === 0 ? <p className="small muted">None yet.</p> : <ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>{problems.map((p) => <li key={p.id}><Link href={`/problems/${p.slug}`} className="link">{p.title}</Link> <span className={`chip ${p.approval === "approved" ? "on" : ""}`}>{p.approval}</span></li>)}</ul>}
                <h4 className="small muted" style={{ fontSize: "0.65rem", letterSpacing: "0.18em", marginTop: 16 }}>Project interests</h4>
                {interests.length === 0 ? <p className="small muted">No interests expressed. <Link href="/problems" className="link">Browse challenges</Link></p> : <ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>{interests.map((i) => <li key={i.problemId}><Link href={`/problems/${i.problem.slug}`} className="link">{i.problem.title}</Link> <span className="muted">· {STAGE_LABEL[i.problem.stage]}</span></li>)}</ul>}
              </section>

              <section className="card dash-panel" aria-labelledby="mm">
                <h3 id="mm">Membership</h3>
                <dl className="small" style={{ margin: 0, display: "grid", gap: 8 }}>
                  <div><dt className="muted">Status</dt><dd style={{ margin: 0 }}>{MEMBERSHIP_LABEL[v.membership]}</dd></div>
                  {app?.decidedAt && <div><dt className="muted">Approved on</dt><dd style={{ margin: 0 }}>{fmtDate(app.decidedAt)}</dd></div>}
                  {divisionName && <div><dt className="muted">Division</dt><dd style={{ margin: 0 }}>{divisionName}</dd></div>}
                  <div><dt className="muted">Roles</dt><dd style={{ margin: 0 }}>{v.roles.map((role) => ROLE_LABEL[role] ?? role).join(", ") || "Learner"}</dd></div>
                </dl>
              </section>
            </div>
          </>
        )}
      </div>
    </>
  );
}
