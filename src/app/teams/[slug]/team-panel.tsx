"use client";

import { useState } from "react";
import Link from "next/link";
import { Act } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";
import { TEAM_STATUS } from "@/lib/constants";
import type { TeamDoc } from "@/server/routes/teams";

export function TeamPanel({ team: t, canCollaborate, signedIn, canModerate, meId, applicationsOpen }: { team: TeamDoc; canCollaborate: boolean; signedIn: boolean; canModerate: boolean; meId: string | null; applicationsOpen: boolean }) {
  const [roleEdit, setRoleEdit] = useState<string | null>(null);
  const [role, setRole] = useState("");

  return (
    <div className="stack">
      {!t.isMember && (
        <div className="card">
          <h3>Join this team</h3>
          {!signedIn ? (
            <p className="small muted"><Link href={`/login?next=/teams/${t.slug}`} className="link">Sign in</Link> as a CORTEX member to request to join.</p>
          ) : !canCollaborate ? (
            <p className="small muted">{applicationsOpen ? <>Collaboration is open to approved CORTEX members. <Link href="/join" className="link">Apply for this audition round</Link>.</> : "Collaboration is open to approved members. Membership applications open after a session ends as third-year members move into fourth year, or when a Community position becomes vacant. Selection includes auditions."}</p>
          ) : t.myRequest ? (
            <>
              <p className="small muted">{t.myRequest.type === "invite" ? "You have been invited to this team." : "Your request is waiting for the team lead."}</p>
              {t.myRequest.type === "invite" ? (
                <div className="row"><Act url={`/api/team-requests/${t.myRequest.id}/decision`} body={{ accept: true }} className="btn sm primary">Accept invitation</Act><Act url={`/api/team-requests/${t.myRequest.id}/decision`} body={{ accept: false }} className="btn sm">Decline</Act></div>
              ) : <Act url={`/api/team-requests/${t.myRequest.id}`} method="DELETE" className="btn sm">Cancel request</Act>}
            </>
          ) : t.status !== "recruiting" ? <p className="small muted">This team is not recruiting.</p> : t.members.length >= t.maxSize ? <p className="small muted">This team is full.</p> : (
            <AutoForm url={`/api/teams/${t.id}/requests`} submitLabel="Send join request" successMessage="Request sent to the team lead." fields={[{ name: "message", label: "Message (optional)", type: "textarea", rows: 3, placeholder: "What would you bring to the team?" }]} />
          )}
        </div>
      )}

      {t.isMember && !t.isLead && (
        <div className="card"><h3>You are in this team</h3><Act url={`/api/teams/${t.id}/members/${meId}`} method="DELETE" confirm="Leave this team?" className="btn sm danger">Leave team</Act></div>
      )}

      {t.canManage && (
        <>
          {t.pending.length > 0 && (
            <div className="card">
              <h3>Pending requests</h3>
              <div className="stack">
                {t.pending.map((r) => (
                  <div key={r.id} className="small">
                    <Link href={`/members/${r.slug}`} className="link">{r.name}</Link> <span className="muted">· {r.type === "invite" ? "invited" : "wants to join"}</span>
                    {r.message && <p className="muted" style={{ margin: "4px 0" }}>“{r.message}”</p>}
                    {r.type === "request" ? (
                      <div className="row"><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: true }} className="btn sm primary">Accept</Act><Act url={`/api/team-requests/${r.id}/decision`} body={{ accept: false }} className="btn sm">Reject</Act></div>
                    ) : <Act url={`/api/team-requests/${r.id}`} method="DELETE" className="btn sm">Withdraw invite</Act>}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="card">
            <h3>Invite a member</h3>
            <AutoForm url={`/api/teams/${t.id}/invites`} submitLabel="Send invitation" reset successMessage="Invitation sent." fields={[{ name: "slug", label: "Member profile name", placeholder: "their-profile-slug", help: "The last part of their profile URL, /members/<slug>." }]} />
          </div>
          <div className="card">
            <h3>Manage members</h3>
            <div className="stack">
              {t.members.map((m) => (
                <div key={m.userId} className="small">
                  <div className="row between"><span>{m.name} <span className="muted">· {m.role}</span></span></div>
                  {roleEdit === m.userId ? (
                    <div className="row" style={{ marginTop: 6 }}>
                      <input className="input" style={{ minHeight: 34 }} value={role} onChange={(e) => setRole(e.target.value)} placeholder="lead, member, or a label" aria-label={`Role for ${m.name}`} />
                      <Act url={`/api/teams/${t.id}/members/${m.userId}`} method="PATCH" body={{ role }} className="btn sm primary">Save</Act>
                    </div>
                  ) : (
                    <div className="row" style={{ marginTop: 6 }}>
                      <button className="btn sm" onClick={() => { setRoleEdit(m.userId); setRole(m.role); }}>Set role</button>
                      {m.userId !== meId && <Act url={`/api/teams/${t.id}/members/${m.userId}`} method="DELETE" confirm={`Remove ${m.name} from the team?`} className="btn sm danger">Remove</Act>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <h3>Project settings</h3>
            <AutoForm
              url={`/api/teams/${t.id}`}
              method="PATCH"
              initial={{ status: t.status, positions: t.positions, repoUrl: t.repoUrl ?? "", demoUrl: t.demoUrl ?? "" }}
              fields={[
                { name: "status", label: "Project status", type: "select", options: TEAM_STATUS.map((s) => ({ value: s, label: s })) },
                { name: "positions", label: "Open positions", type: "number" },
                { name: "repoUrl", label: "Repository", type: "url" },
                { name: "demoUrl", label: "Demo link", type: "url" },
              ]}
            />
            {canModerate && !t.isLead && <p className="small muted" style={{ marginTop: 10 }}>You are editing as a moderator.</p>}
          </div>
        </>
      )}
    </div>
  );
}
