import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Moderation" };

export default async function Moderation({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const v = await getViewer();
  if (!v || !(v.perms.has("discussion.moderate") || v.perms.has("blog.moderate"))) notFound();
  const { status } = await searchParams;
  const canComments = v.perms.has("discussion.moderate");
  const canPosts = v.perms.has("blog.moderate");

  const reports = canComments ? await db.report.findMany({ where: { status: "open" }, orderBy: { createdAt: "asc" }, include: { reporter: { select: { profile: { select: { displayName: true } } } } } }) : [];
  const enriched = await Promise.all(reports.map(async (r) => {
    if (r.targetType === "post") {
      const p = await db.post.findUnique({ where: { id: r.targetId }, select: { title: true, slug: true, status: true } });
      return { ...r, preview: p?.title ?? "(deleted)", slug: p?.slug, state: p?.status };
    }
    const c = await db.comment.findUnique({ where: { id: r.targetId }, select: { body: true, status: true, post: { select: { slug: true } } } });
    return { ...r, preview: c?.body.slice(0, 220) ?? "(deleted)", slug: c?.post.slug, state: c?.status };
  }));
  const posts = canPosts ? await db.post.findMany({ where: status ? { status } : {}, orderBy: { updatedAt: "desc" }, take: 60, include: { author: { select: { profile: { select: { displayName: true } } } }, _count: { select: { comments: true } } } }) : [];

  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Moderation</h1>
      {canComments && (
        <section className="stack" aria-labelledby="rep">
          <h2 id="rep" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Open reports · {enriched.length}</h2>
          {enriched.length === 0 && <div className="empty">No open reports.</div>}
          {enriched.map((r) => (
            <article key={r.id} className="card stack">
              <div className="row between"><span className="small"><span className="chip solid">{r.targetType}</span> <b>{r.reason}</b> · reported by {r.reporter.profile?.displayName} · {fmtDate(r.createdAt)}</span>{r.slug && <Link className="link small" href={`/insights/${r.slug}`}>Open ↗</Link>}</div>
              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{r.preview}</p>
              {r.details && <p className="small muted" style={{ margin: 0 }}>Reporter: {r.details}</p>}
              <div className="row">
                <Act url={`/api/admin/reports/${r.id}/resolve`} body={{ action: "dismiss" }} className="btn sm">Dismiss</Act>
                {r.targetType === "comment" && <Act url={`/api/admin/reports/${r.id}/resolve`} body={{ action: "hide" }} promptReason="Note:" className="btn sm">Hide</Act>}
                {(r.targetType === "comment" || canPosts) && <Act url={`/api/admin/reports/${r.id}/resolve`} body={{ action: "remove" }} promptReason="Reason (sent to the author):" className="btn sm danger">Remove</Act>}
              </div>
            </article>
          ))}
        </section>
      )}
      {canPosts && (
        <section className="stack" aria-labelledby="pst">
          <h2 id="pst" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Articles</h2>
          <div className="tabs">{[["", "All"], ["published", "Published"], ["draft", "Drafts"], ["removed", "Removed"]].map(([s, l]) => <Link key={s} href={`/admin/moderation${s ? `?status=${s}` : ""}`} aria-current={(status ?? "") === s ? "page" : undefined}>{l}</Link>)}</div>
          <div className="table-wrap"><table className="table"><thead><tr><th>Title</th><th>Author</th><th>Status</th><th>Q&amp;A</th><th>Actions</th></tr></thead><tbody>
            {posts.map((p) => (
              <tr key={p.id}>
                <td>{p.status === "published" ? <Link href={`/insights/${p.slug}`} className="link">{p.title}</Link> : p.title}{p.featured && <span className="chip on" style={{ marginLeft: 8 }}>featured</span>}</td>
                <td>{p.author.profile?.displayName}</td>
                <td><span className={`chip ${p.status === "published" ? "on" : p.status === "removed" ? "solid" : ""}`}>{p.status}</span></td>
                <td>{p._count.comments}</td>
                <td><span className="row">
                  {p.status === "published" && <Act url={`/api/admin/posts/${p.id}/moderate`} body={{ action: p.featured ? "unfeature" : "feature" }}>{p.featured ? "Unfeature" : "Feature"}</Act>}
                  {p.status === "published" && <Act url={`/api/admin/posts/${p.id}/moderate`} body={{ action: "remove" }} promptReason="Reason (emailed to the author):" className="btn sm danger">Remove</Act>}
                  {p.status === "removed" && <Act url={`/api/admin/posts/${p.id}/moderate`} body={{ action: "restore" }}>Restore</Act>}
                </span></td>
              </tr>
            ))}
            {posts.length === 0 && <tr><td colSpan={5} className="muted">No articles.</td></tr>}
          </tbody></table></div>
          <p className="small muted">To restrict an author, suspend their account from <Link href="/admin/users" className="link">Users &amp; roles</Link>.</p>
        </section>
      )}
    </div>
  );
}
