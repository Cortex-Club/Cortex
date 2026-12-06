import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSetting } from "@/server/site";
import { Act } from "@/components/ui/act";
import { fmtDate } from "@/components/ui/misc";
import { ApplicationAnswers } from "./answers";

export const metadata: Metadata = { title: "Applications" };

const TABS = [["", "All"], ["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"]] as const;

export default async function Applications({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const v = await getViewer();
  if (!v?.perms.has("membership.review")) notFound();
  const { status: raw } = await searchParams;
  const status = TABS.some(([k]) => k && k === raw) ? raw : undefined;
  const [rows, divisions, fields, reviewers, counts, join] = await Promise.all([
    db.membershipApplication.findMany({ where: { status }, orderBy: { createdAt: "desc" }, take: 200, include: { user: { select: { email: true, profile: { select: { slug: true } } } } } }),
    db.division.findMany(),
    db.applicationField.findMany(),
    db.profile.findMany({ select: { userId: true, displayName: true } }),
    db.membershipApplication.groupBy({ by: ["status"], _count: true }),
    getSetting("join"),
  ]);
  const count = (k: string) => (k ? counts.find((c) => c.status === k)?._count ?? 0 : counts.reduce((n, c) => n + c._count, 0));
  const div = new Map(divisions.map((d) => [d.id, d.name]));
  const label = new Map(fields.map((f) => [f.key, f.label]));
  const who = new Map(reviewers.map((r) => [r.userId, r.displayName]));
  return (
    <div className="stack">
      <header className="app-head">
        <h1>Membership applications</h1>
        <p>Select someone only after they have done the audition for this round.</p>
      </header>
      <section className="card stack">
        <h2>Join form: {join.applicationsOpen ? "open" : "closed"}</h2>
        <p className="small muted">{join.applicationsOpen ? "Anyone with an account can apply on the Join page." : "The Join page says applications are closed, and nobody can apply."}</p>
        <div className="row">
          {v.perms.has("site.manage") && (
            <Act url="/api/admin/site/join" method="PUT" body={{ ...join, applicationsOpen: !join.applicationsOpen }} className={join.applicationsOpen ? "btn sm" : "btn primary sm"}
              confirm={join.applicationsOpen ? "Close applications? The Join page will stop taking new ones." : "Open applications? Anyone with an account can apply on the Join page."}>
              {join.applicationsOpen ? "Close applications" : "Open applications"}
            </Act>
          )}
          {v.perms.has("settings.manage") && <Link href="/admin/settings#app-f-join" className="btn sm">Edit form questions</Link>}
          {v.perms.has("site.manage") && <Link href="/admin/website#jn" className="btn sm">Edit Join page text</Link>}
          <Link href="/join" className="link small">View the form</Link>
        </div>
      </section>
      <nav className="tabs" aria-label="Filter applications">
        {TABS.map(([k, name]) => (
          <Link key={k} href={k ? `/admin/applications?status=${k}` : "/admin/applications"} aria-current={(status ?? "") === k ? "page" : undefined}>{name} ({count(k)})</Link>
        ))}
      </nav>
      {rows.length === 0 && <div className="empty">{status ? `No ${status} applications.` : "No applications yet."}</div>}
      {rows.map((a) => {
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
            <ApplicationAnswers a={a} division={div} label={label} />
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
