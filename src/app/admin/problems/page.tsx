import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { STAGE_LABEL } from "@/lib/constants";
import { Act } from "@/components/ui/act";
import { fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Problem Lab" };

export default async function ProblemsAdmin() {
  const v = await getViewer();
  if (!v?.perms.has("problem.approve")) notFound();
  const [rows, subs] = await Promise.all([
    db.problem.findMany({ orderBy: [{ approval: "asc" }, { createdAt: "desc" }], include: { suggestedBy: { select: { profile: { select: { displayName: true } } } }, _count: { select: { interests: true } } } }),
    db.problemSubmission.findMany({ where: { status: "submitted" }, orderBy: { createdAt: "asc" }, include: { problem: { select: { title: true, slug: true } }, user: { select: { profile: { select: { displayName: true } } } } } }),
  ]);
  const pending = rows.filter((r) => r.approval === "pending");
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Problem Lab</h1>
      <section className="stack" aria-labelledby="pend">
        <h2 id="pend" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Awaiting approval · {pending.length}</h2>
        {pending.length === 0 && <div className="empty">No suggestions waiting.</div>}
        {pending.map((p) => (
          <article key={p.id} className="card stack">
            <div className="row between"><h3 style={{ margin: 0 }}>{p.title}</h3><span className="small muted">{p.suggestedBy.profile?.displayName} · {fmtDate(p.createdAt)}</span></div>
            <p className="small" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{p.description}</p>
            <div className="row">
              <Act url={`/api/admin/problems/${p.id}/decision`} body={{ decision: "approve" }} className="btn sm primary">Approve &amp; publish</Act>
              <Act url={`/api/admin/problems/${p.id}/decision`} body={{ decision: "reject" }} promptReason="Feedback for the author:" className="btn sm danger">Reject</Act>
              <Link href={`/problems/${p.slug}`} className="link small">Preview</Link>
            </div>
          </article>
        ))}
      </section>
      <section className="stack" aria-labelledby="subm">
        <h2 id="subm" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Submissions to review · {subs.length}</h2>
        {subs.length === 0 && <div className="empty">No submissions waiting.</div>}
        {subs.map((s) => (
          <article key={s.id} className="card stack">
            <div className="row between"><Link href={`/problems/${s.problem.slug}`} className="link"><b>{s.problem.title}</b></Link><span className="small muted">{s.user.profile?.displayName} · {fmtDate(s.createdAt)}</span></div>
            <p className="small" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{s.summary}</p>
            <div className="row small"><a className="link" href={s.repoUrl} target="_blank" rel="noopener noreferrer">Repository ↗</a>{s.demoUrl && <a className="link" href={s.demoUrl} target="_blank" rel="noopener noreferrer">Demo ↗</a>}</div>
            <div className="row">
              <Act url={`/api/admin/problems/submissions/${s.id}/review`} body={{ status: "accepted", complete: true }} className="btn sm primary">Accept &amp; mark completed</Act>
              <Act url={`/api/admin/problems/submissions/${s.id}/review`} body={{ status: "accepted" }} className="btn sm">Accept only</Act>
              <Act url={`/api/admin/problems/submissions/${s.id}/review`} body={{ status: "changes_requested" }} promptReason="What should change?" className="btn sm">Request changes</Act>
            </div>
          </article>
        ))}
      </section>
      <section aria-labelledby="all">
        <h2 id="all" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>All challenges</h2>
        <div className="table-wrap"><table className="table"><thead><tr><th>Title</th><th>Approval</th><th>Stage</th><th>Interested</th></tr></thead><tbody>
          {rows.map((p) => <tr key={p.id}><td><Link href={`/problems/${p.slug}`} className="link">{p.title}</Link></td><td><span className={`chip ${p.approval === "approved" ? "on" : ""}`}>{p.approval}</span></td><td>{STAGE_LABEL[p.stage]}</td><td>{p._count.interests}</td></tr>)}
        </tbody></table></div>
      </section>
    </div>
  );
}
