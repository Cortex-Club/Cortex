import type { Metadata } from "next";
import { Fragment } from "react";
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
      <header className="app-head">
        <h1>Membership applications</h1>
        <p>Select someone only after they have done the audition for this round.</p>
      </header>
      <div className="tabs">
        {["pending", "approved", "rejected"].map((s) => <Link key={s} href={`/admin/applications?status=${s}`} aria-current={status === s ? "page" : undefined}>{s[0].toUpperCase() + s.slice(1)}</Link>)}
      </div>
      {rows.length === 0 && <div className="empty">No {status} applications.</div>}
      {rows.map((a) => {
        const answers = parseJson<Record<string, string>>(a.answers, {});
        return (
          <article key={a.id} className="review">
            <header className="review-head">
              <div>
                <h2>{a.fullName}</h2>
                <p className="small muted">{a.branch} · {a.academicYear} · applied {fmtDate(a.createdAt)}</p>
                <p className="small muted">{a.user.email}{a.collegeEmail ? ` · college: ${a.collegeEmail}` : ""}</p>
              </div>
              <div className="review-links">
                {a.user.profile && <Link href={`/members/${a.user.profile.slug}`} className="link small">Profile</Link>}
                {a.githubUrl && <a href={a.githubUrl} target="_blank" rel="noopener noreferrer nofollow" className="link small">GitHub ↗</a>}
                {a.xUrl && <a href={a.xUrl} target="_blank" rel="noopener noreferrer nofollow" className="link small">X ↗</a>}
              </div>
            </header>
            <dl className="answers-grid">
              <dt>Preferred division</dt><dd>{a.preferredDivisionId ? div.get(a.preferredDivisionId) : "No preference"}</dd>
              {parseList(a.interests).length > 0 && <><dt>Interests</dt><dd>{parseList(a.interests).join(", ")}</dd></>}
              {parseList(a.skills).length > 0 && <><dt>Skills</dt><dd>{parseList(a.skills).join(", ")}</dd></>}
              {a.experience && <><dt>Projects and experience</dt><dd className="pre">{a.experience}</dd></>}
              <dt>Motivation</dt><dd className="pre">{a.motivation}</dd>
              {Object.entries(answers).filter(([, val]) => String(val ?? "").trim()).map(([k, val]) => <Fragment key={k}><dt>{label.get(k) ?? k}</dt><dd className="pre">{val}</dd></Fragment>)}
            </dl>
            {a.status === "pending" ? (
              <div className="review-actions">
                <span className="small muted">Pending since {fmtDate(a.createdAt)}</span>
                <div className="row">
                  <Act url={`/api/admin/applications/${a.id}/decision`} body={{ decision: "reject" }} promptReason="Optional note to the applicant (included in the email):" className="btn sm">Reject</Act>
                  <Act url={`/api/admin/applications/${a.id}/decision`} body={{ decision: "approve" }} className="btn primary sm" confirm={`Confirm ${a.fullName} has completed the audition and should be selected as a CORTEX Community member? They will be emailed.`}>Select after audition</Act>
                </div>
              </div>
            ) : (
              <p className="review-actions small muted">{a.status === "approved" ? "Selected" : "Not selected"} {fmtDate(a.decidedAt)}{a.reviewerId ? ` by ${who.get(a.reviewerId) ?? "an administrator"}` : ""}{a.reviewNote ? ` · Note: ${a.reviewNote}` : ""}</p>
            )}
          </article>
        );
      })}
    </div>
  );
}
