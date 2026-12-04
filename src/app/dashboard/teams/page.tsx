import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { Panel } from "@/components/dashboard/parts";

export const metadata: Metadata = { title: "My teams", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MyTeams() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard/teams");
  if (!v.isMember) notFound();
  const [teams, requests] = await Promise.all([
    db.teamMember.findMany({ where: { userId: v.id }, include: { team: { include: { _count: { select: { members: true } } } } } }),
    db.teamRequest.findMany({ where: { status: "pending", OR: [{ userId: v.id }, { team: { members: { some: { userId: v.id, role: "lead" } } }, type: "request" }] }, include: { team: { select: { name: true, slug: true } }, user: { select: { profile: { select: { displayName: true } } } } } }),
  ]);
  const invitations = requests.filter((r) => r.type === "invite" && r.userId === v.id);
  const incoming = requests.filter((r) => r.type === "request" && r.userId !== v.id);
  const outgoing = requests.filter((r) => r.type === "request" && r.userId === v.id);
  return (
    <div className="dash">
      <header className="set-head row between">
        <div><h1>My teams</h1><p className="muted">Teams you are in and requests waiting on you.</p></div>
        <Link href="/teams/new" className="btn sm primary">Create a team</Link>
      </header>

      {(invitations.length > 0 || incoming.length > 0 || outgoing.length > 0) && (
        <Panel id="req" title="Requests">
          <ul className="list-rows">
            {invitations.map((r) => (
              <li key={r.id} className="list-row">
                <span className="small"><b>Invitation</b> to join <Link href={`/teams/${r.team.slug}`} className="link">{r.team.name}</Link></span>
                <span className="row"><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: true }} className="btn sm primary">Accept</Act><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: false }} className="btn sm">Decline</Act></span>
              </li>
            ))}
            {incoming.map((r) => (
              <li key={r.id} className="list-row">
                <span className="small"><b>{r.user.profile?.displayName}</b> wants to join <Link href={`/teams/${r.team.slug}`} className="link">{r.team.name}</Link></span>
                <span className="row"><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: true }} className="btn sm primary">Accept</Act><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: false }} className="btn sm">Reject</Act></span>
              </li>
            ))}
            {outgoing.map((r) => <li key={r.id} className="list-row"><span className="small">Request to join {r.team.name}</span><span className="small muted">Waiting</span></li>)}
          </ul>
        </Panel>
      )}

      <Panel id="mt" title="Teams" action={<Link href="/teams" className="link small">Browse teams →</Link>}>
        {teams.length === 0 ? <p className="small muted">You are not in a team yet.</p> : (
          <ul className="list-rows">
            {teams.map((t) => <li key={t.teamId} className="list-row"><Link href={`/teams/${t.team.slug}`} className="link">{t.team.name}</Link><span className="small muted">{t.role} · {t.team.status} · {t.team._count.members} members</span></li>)}
          </ul>
        )}
      </Panel>

    </div>
  );
}
