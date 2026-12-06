import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMIC_YEARS, BRANCHES } from "@/lib/constants";
import type { Prisma } from "@/generated/prisma/client";
import { getSetting } from "@/server/site";
import { LiveFilters } from "@/components/ui/live-filters";
import { Act } from "@/components/ui/act";
import { fmtDate, fmtDateTime } from "@/components/ui/misc";
import { ApplicationAnswers } from "./answers";

export const metadata: Metadata = { title: "Applications" };

const TABS = [["", "All"], ["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"]] as const;

export default async function Applications({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; branch?: string; year?: string; view?: string }> }) {
  const v = await getViewer();
  if (!v?.perms.has("membership.review")) notFound();
  const { status: raw, q: rawQ, branch: rawBranch, year: rawYear, view } = await searchParams;
  const compact = view !== "open"; // folded to name lines by default; "Expand all" opens them
  const status = TABS.some(([k]) => k && k === raw) ? raw : undefined;
  const q = rawQ?.trim().slice(0, 100) || undefined;
  const branch = BRANCHES.find((b) => b === rawBranch);
  const year = ACADEMIC_YEARS.find((y) => y === rawYear);
  const search: Prisma.MembershipApplicationWhereInput = {
    ...(q ? { OR: [{ fullName: { contains: q, mode: "insensitive" } }, { collegeEmail: { contains: q, mode: "insensitive" } }, { user: { email: { contains: q, mode: "insensitive" } } }] } : {}),
    ...(branch ? { branch } : {}),
    ...(year ? { academicYear: year } : {}),
  };
  // The tabs keep the search and the view; the search form keeps the tab.
  const tabHref = (k: string, c = compact) => { const sp = new URLSearchParams(Object.entries({ status: k, q, branch, year, view: c ? "" : "open" }).filter((e): e is [string, string] => !!e[1])); return `/admin/applications${sp.size ? `?${sp}` : ""}`; };
  const [rows, divisions, fields, reviewers, counts, join] = await Promise.all([
    db.membershipApplication.findMany({ where: { status, ...search }, orderBy: { createdAt: "desc" }, take: 200, include: { user: { select: { email: true, profile: { select: { slug: true } } } } } }),
    db.division.findMany(),
    db.applicationField.findMany(),
    db.profile.findMany({ select: { userId: true, displayName: true } }),
    db.membershipApplication.groupBy({ by: ["status"], where: search, _count: true }),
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
        <h2>Join form: {join.applicationsOpen ? "Live" : "Not published"}</h2>
        <p className="small muted">{join.applicationsOpen ? "Anyone with a verified account can apply on the Join page." : "The Join page says the form isn’t published yet, and nobody can apply."}{join.closesAt && ` ${Date.parse(join.closesAt) > Date.now() ? "Closes automatically on" : "Closed automatically on"} ${fmtDateTime(join.closesAt)} IST.`}</p>
        <div className="row">
          {v.perms.has("site.manage") && (
            <Act url="/api/admin/site/join" method="PUT" body={{ ...join, applicationsOpen: !join.applicationsOpen, closesAt: join.closesAt && Date.parse(join.closesAt) > Date.now() ? join.closesAt : null }} className={join.applicationsOpen ? "btn sm" : "btn primary sm"}
              confirm={join.applicationsOpen ? "Unpublish the form? The Join page will stop taking applications." : "Publish the form? Anyone with a verified account can apply on the Join page."}>
              {join.applicationsOpen ? "Unpublish form" : "Publish form"}
            </Act>
          )}
          {v.perms.has("settings.manage") && <Link href="/admin/join-form" className="btn sm">Edit or preview the form</Link>}
          {v.perms.has("site.manage") && <Link href="/admin/website#jn" className="btn sm">Edit Join page text</Link>}
          <Link href="/join" className="link small">View the form</Link>
        </div>
      </section>
      <nav className="tabs" aria-label="Filter applications">
        {TABS.map(([k, name]) => (
          <Link key={k} href={tabHref(k)} aria-current={(status ?? "") === k ? "page" : undefined}>{name} ({count(k)})</Link>
        ))}
      </nav>
      <LiveFilters action="/admin/applications" className="filter-bar">
        {status && <input type="hidden" name="status" value={status} />}
        {!compact && <input type="hidden" name="view" value="open" />}
        <div className="filter-search">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.6" /><path d="m16 16 4.4 4.4" /></svg>
          <label htmlFor="q" className="sr-only">Search applications</label>
          <input id="q" name="q" type="search" className="input" defaultValue={q} placeholder="Search by name or email" autoComplete="off" />
        </div>
        <div className="filter-selects">
          <div className="field"><label htmlFor="branch">Branch</label><select id="branch" name="branch" className="input" defaultValue={branch ?? ""}><option value="">Any</option>{BRANCHES.map((b) => <option key={b}>{b}</option>)}</select></div>
          <div className="field"><label htmlFor="year">Year</label><select id="year" name="year" className="input" defaultValue={year ?? ""}><option value="">Any</option>{ACADEMIC_YEARS.map((y) => <option key={y}>{y}</option>)}</select></div>
          {(q || branch || year) && <Link href={tabHref(status ?? "")} className="btn sm filter-clear">Clear search</Link>}
          <Link href={tabHref(status ?? "", !compact)} className="btn sm" scroll={false}>{compact ? "Expand all" : "Collapse all"}</Link>
          {/* A plain link: the browser downloads it with the admin's own session cookie. */}
          <a href={`/api/admin/applications.csv${status ? `?status=${status}` : ""}`} className="btn sm" download>Download {status ?? "all"} as CSV</a>
        </div>
      </LiveFilters>
      {rows.length === 0 && <div className="empty">{q || branch || year ? "No applications match this search." : status ? `No ${status} applications.` : "No applications yet."}</div>}
      {rows.map((a) => {
        return (
          <details key={a.id} className="review" open={!compact}>
            <summary className="review-head">
              <div>
                <h2>{a.fullName}</h2>
                <p className="small muted">{a.branch} · {a.academicYear} · applied {fmtDate(a.createdAt)}{!status && a.status !== "pending" ? ` · ${a.status === "approved" ? "selected" : "not selected"}` : ""}</p>
                <p className="small muted">{a.user.email}{a.collegeEmail ? ` · college: ${a.collegeEmail}` : ""}</p>
              </div>
              <div className="review-links">
                {a.user.profile && <Link href={`/members/${a.user.profile.slug}`} className="link small">Profile</Link>}
                {a.githubUrl && <a href={a.githubUrl} target="_blank" rel="noopener noreferrer nofollow" className="link small">GitHub ↗</a>}
                {a.xUrl && <a href={a.xUrl} target="_blank" rel="noopener noreferrer nofollow" className="link small">X ↗</a>}
              </div>
            </summary>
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
          </details>
        );
      })}
    </div>
  );
}
