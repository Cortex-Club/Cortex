import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { STAGE_LABEL } from "@/lib/constants";
import { profileCompletion } from "@/server/profiles";
import { getSetting } from "@/server/site";
import { Act } from "@/components/ui/act";
import { fmtDate } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const MEMBERSHIP_LABEL: Record<string, string> = { none: "Not applied", pending: "Pending review", approved: "Approved", rejected: "Not approved" };
const ROLE_LABEL: Record<string, string> = { member: "Community member", associate: "Associate", cortex_team_lead: "Team Lead", division_lead: "Division Lead", treasurer: "Treasurer", president: "President", vice_president: "Vice President", faculty_coordinator: "Faculty Coordinator", admin: "Administrator", user: "Learner" };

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

  return (
    <>
      <PageHead eyebrow="Dashboard" title={`Hello, ${v.name.split(" ")[0]}`}>
        <span className="chips" style={{ display: "inline-flex" }}>
          <span className="chip on">{member ? "Community member" : "Learner"}</span>
          <span className={`chip ${v.emailVerified ? "on" : "solid"}`}>{v.emailVerified ? "Email verified" : "Email not verified"}</span>
          <span className={`chip ${v.membership === "approved" ? "solid" : ""}`}>Membership: {MEMBERSHIP_LABEL[v.membership]}</span>
          {v.isLead && <span className="chip on">Division lead</span>}
        </span>
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        {!v.emailVerified && <div className="alert warn" role="status">Verify your email to unlock posting, saving and applying. <Link href="/verify-email" className="link">Resend the link</Link></div>}
        {v.emailVerified && !member && v.membership !== "pending" && <div className="alert">You are a CORTEX learner. {join?.applicationsOpen ? <><Link href="/join" className="link">Apply for this audition round</Link> to be considered for Community membership.</> : <>Applications open after a session ends as third-year members move into fourth year, or when a Community position becomes vacant. Selection includes auditions. <Link href="/join" className="link">View membership details</Link>.</>}</div>}
        {v.membership === "pending" && <div className="alert">Your application is in the selection process. CORTEX will contact you about audition arrangements and the outcome.</div>}

        <div className="grid c3" style={{ alignItems: "start" }}>
          <section className="card" aria-labelledby="pc">
            <h3 id="pc">Profile</h3>
            <div className="progress" role="progressbar" aria-valuenow={comp.percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${comp.percent}%` }} /></div>
            <p className="small" style={{ margin: "8px 0" }}><b>{comp.percent}%</b> complete</p>
            {comp.missing.length > 0 && <ul className="small muted" style={{ paddingLeft: 18, margin: "0 0 12px" }}>{comp.missing.slice(0, 4).map((m) => <li key={m}>{m}</li>)}</ul>}
            <div className="row"><Link href="/dashboard/settings" className="btn sm">Edit profile</Link><Link href={`/members/${profile.slug}`} className="btn sm">View public</Link></div>
          </section>

          <section className="card" aria-labelledby="la">
            <h3 id="la">Learning activity</h3>
            {saves.length === 0 ? <p className="small muted">No saved roadmaps. <Link href="/learn" className="link">Browse the Learning Hub</Link></p> : (
              <div className="stack">
                {saves.slice(0, 4).map((s) => {
                  const total = s.roadmap.stages.reduce((n, st) => n + st.topics.length, 0);
                  const done = doneBy.get(s.roadmapId) ?? 0;
                  const pct = total ? Math.round((done / total) * 100) : 0;
                  return (
                    <div key={s.roadmapId}>
                      <Link href={`/learn/${s.roadmap.slug}`} className="link">{s.roadmap.title}</Link>
                      <div className="progress" style={{ margin: "6px 0 4px" }}><i style={{ width: `${pct}%` }} /></div>
                      <span className="small muted">{done}/{total} topics{s.goal ? ` · Goal: ${s.goal}` : ""}{s.targetDate ? ` · by ${fmtDate(s.targetDate)}` : ""}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="sr">
            <h3 id="sr">Saved</h3>
            <h4 className="small muted" style={{ fontSize: "0.65rem", letterSpacing: "0.18em" }}>Research</h4>
            {bookmarks.length === 0 ? <p className="small muted">Nothing saved. <Link href="/research" className="link">Browse Radar</Link></p> : <ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>{bookmarks.map((b) => <li key={b.resourceId}><a href={b.resource.url} target="_blank" rel="noopener noreferrer" className="link">{b.resource.title} ↗</a></li>)}</ul>}
            {savedProblems.length > 0 && (<><h4 className="small muted" style={{ fontSize: "0.65rem", letterSpacing: "0.18em", marginTop: 16 }}>Challenges</h4><ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>{savedProblems.map((b) => <li key={b.problemId}><Link href={`/problems/${b.problem.slug}`} className="link">{b.problem.title}</Link> <span className="muted">· {STAGE_LABEL[b.problem.stage]}</span></li>)}</ul></>)}
          </section>
        </div>

        <section style={{ marginTop: 32 }} className="card" aria-labelledby="qa">
          <h3 id="qa">My questions &amp; replies</h3>
          {myComments.length === 0 ? <p className="small muted">You have not taken part in a discussion yet. Open an <Link href="/insights" className="link">article</Link> and ask a question.</p> : (
            <ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {myComments.map((c) => <li key={c.id}><span className="kind-tag">{c.kind === "followup" ? "Follow-up" : c.kind}</span> on <Link href={`/insights/${c.post.slug}#c-${c.id}`} className="link">{c.post.title}</Link><br /><span className="muted">{c.body.slice(0, 140)}{c.body.length > 140 ? "…" : ""}</span></li>)}
            </ul>
          )}
        </section>

        <section style={{ marginTop: 24 }} className="card" aria-labelledby="my-events">
          <div className="row between"><h3 id="my-events" style={{ margin: 0 }}>My event registrations</h3><Link href="/events" className="link">Browse events →</Link></div>
          {eventRegistrations.length ? <div className="stack" style={{ marginTop: 12 }}>{eventRegistrations.map((r) => <div className="row between" key={r.id}><div><Link className="link" href={`/events/${r.event.slug}`}>{r.event.title}</Link><div className="small muted">{new Intl.DateTimeFormat("en-IN", { timeZone: r.event.timezone, dateStyle: "medium", timeStyle: "short" }).format(r.event.startsAt)} · {r.event.timezone} · {r.code}</div></div><span className={`chip ${r.status === "confirmed" ? "on" : ""}`}>{r.status}</span></div>)}</div> : <p className="small muted" style={{ marginTop: 12 }}>You have no active event registrations yet.</p>}
        </section>

        {member && (
          <>
            <h2 style={{ margin: "56px 0 20px", fontSize: "1rem", letterSpacing: "0.2em" }} className="muted">Member workspace</h2>
            <div className="grid c2" style={{ alignItems: "start" }}>
              <section className="card" aria-labelledby="mb">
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

              <section className="card" aria-labelledby="mt">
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

              <section className="card" aria-labelledby="mc">
                <div className="row between"><h3 id="mc" style={{ margin: 0 }}>Challenges</h3><Link href="/problems/suggest" className="btn sm">Suggest</Link></div>
                <h4 className="small muted" style={{ fontSize: "0.65rem", letterSpacing: "0.18em", marginTop: 14 }}>My suggestions</h4>
                {problems.length === 0 ? <p className="small muted">None yet.</p> : <ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>{problems.map((p) => <li key={p.id}><Link href={`/problems/${p.slug}`} className="link">{p.title}</Link> <span className={`chip ${p.approval === "approved" ? "on" : ""}`}>{p.approval}</span></li>)}</ul>}
                <h4 className="small muted" style={{ fontSize: "0.65rem", letterSpacing: "0.18em", marginTop: 16 }}>Project interests</h4>
                {interests.length === 0 ? <p className="small muted">No interests expressed. <Link href="/problems" className="link">Browse challenges</Link></p> : <ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>{interests.map((i) => <li key={i.problemId}><Link href={`/problems/${i.problem.slug}`} className="link">{i.problem.title}</Link> <span className="muted">· {STAGE_LABEL[i.problem.stage]}</span></li>)}</ul>}
              </section>

              <section className="card" aria-labelledby="mm">
                <h3 id="mm">Membership</h3>
                <dl className="small" style={{ margin: 0, display: "grid", gap: 8 }}>
                  <div><dt className="muted">Status</dt><dd style={{ margin: 0 }}>{MEMBERSHIP_LABEL[v.membership]}</dd></div>
                  {app?.decidedAt && <div><dt className="muted">Approved on</dt><dd style={{ margin: 0 }}>{fmtDate(app.decidedAt)}</dd></div>}
                  {profile.divisionId && <div><dt className="muted">Division</dt><dd style={{ margin: 0 }}>{(await db.division.findUnique({ where: { id: profile.divisionId } }))?.name}</dd></div>}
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
