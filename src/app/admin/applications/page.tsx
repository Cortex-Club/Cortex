import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseJson, parseList } from "@/lib/utils";
import { Act } from "@/components/ui/act";
import { fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Applications" };

export default async function Applications({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const v = await getViewer();
  if (!v?.perms.has("membership.review")) notFound();
  const { status = "pending" } = await searchParams;
  const [rows, divisions, fields, reviewers] = await Promise.all([
    db.membershipApplication.findMany({ where: { status }, orderBy: { createdAt: status === "pending" ? "asc" : "desc" }, take: 100, include: { user: { select: { email: true, profile: { select: { slug: true } } } } } }),
    db.division.findMany(),
    db.applicationField.findMany(),
    db.profile.findMany({ select: { userId: true, displayName: true } }),
  ]);
  const div = new Map(divisions.map((d) => [d.id, d.name]));
  const label = new Map(fields.map((f) => [f.key, f.label]));
  const who = new Map(reviewers.map((r) => [r.userId, r.displayName]));
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Membership applications</h1>
      <p className="small muted">Confirm an applicant has completed an audition in the relevant selection round before recording a selection.</p>
      <div className="tabs">
        {["pending", "approved", "rejected"].map((s) => <Link key={s} href={`/admin/applications?status=${s}`} aria-current={status === s ? "page" : undefined}>{s[0].toUpperCase() + s.slice(1)}</Link>)}
      </div>
      {rows.length === 0 && <div className="empty">No {status} applications.</div>}
      {rows.map((a) => {
        const answers = parseJson<Record<string, string>>(a.answers, {});
        return (
          <article key={a.id} className="card stack">
            <div className="row between">
              <div>
                <h3 style={{ margin: 0 }}>{a.fullName}</h3>
                <div className="small muted">{a.user.email} · {a.branch} · {a.academicYear}{a.collegeEmail ? ` · college: ${a.collegeEmail}` : ""} · applied {fmtDate(a.createdAt)}</div>
              </div>
              <span className={`chip ${a.status === "approved" ? "solid" : a.status === "pending" ? "on" : ""}`}>{a.status}</span>
            </div>
            <div className="grid c2 small">
              <div><b>Interests</b><div className="chips" style={{ marginTop: 4 }}>{parseList(a.interests).map((i) => <span key={i} className="chip">{i}</span>)}</div></div>
              <div><b>Skills</b><div className="chips" style={{ marginTop: 4 }}>{parseList(a.skills).map((i) => <span key={i} className="chip">{i}</span>)}</div></div>
              <div><b>Preferred division:</b> {a.preferredDivisionId ? div.get(a.preferredDivisionId) : "No preference"}</div>
              <div className="row" style={{ gap: 10 }}>{a.githubUrl && <a href={a.githubUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">GitHub ↗</a>}{a.xUrl && <a href={a.xUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">X ↗</a>}{a.user.profile && <Link href={`/members/${a.user.profile.slug}`} className="link">Profile</Link>}</div>
            </div>
            {a.experience && <div className="small"><b>Projects &amp; experience</b><p style={{ whiteSpace: "pre-wrap", margin: "4px 0 0" }}>{a.experience}</p></div>}
            <div className="small"><b>Motivation</b><p style={{ whiteSpace: "pre-wrap", margin: "4px 0 0" }}>{a.motivation}</p></div>
            {Object.entries(answers).map(([k, val]) => <div key={k} className="small"><b>{label.get(k) ?? k}</b><p style={{ margin: "4px 0 0" }}>{val}</p></div>)}
            {a.status === "pending" ? (
              <div className="row">
                <Act url={`/api/admin/applications/${a.id}/decision`} body={{ decision: "approve" }} className="btn primary sm" confirm={`Confirm ${a.fullName} has completed the audition and should be selected as a CORTEX Community member? They will be emailed.`}>Select after audition</Act>
                <Act url={`/api/admin/applications/${a.id}/decision`} body={{ decision: "reject" }} promptReason="Optional note to the applicant (included in the email):" className="btn danger sm">Reject</Act>
              </div>
            ) : (
              <div className="small muted">Decided {fmtDate(a.decidedAt)}{a.reviewerId ? ` by ${who.get(a.reviewerId) ?? "an administrator"}` : ""}{a.reviewNote ? ` · Note: ${a.reviewNote}` : ""}</div>
            )}
          </article>
        );
      })}
    </div>
  );
}
