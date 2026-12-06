import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "My articles", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MyArticles() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard/articles");
  if (!v.isMember && !v.perms.has("blog.create")) notFound();
  const posts = await db.post.findMany({ where: { authorId: v.id }, orderBy: { updatedAt: "desc" }, select: { id: true, slug: true, title: true, status: true, viewCount: true, updatedAt: true, _count: { select: { comments: true } } } });
  const published = posts.filter((p) => p.status === "published");
  return (
    <div className="dash">
      <header className="set-head row between">
        <div><h1>My articles</h1><p className="muted">Drafts are only visible to you.</p></div>
        <Link href="/articles/write" className="btn sm primary">Write an article</Link>
      </header>
      <div className="tiles">
        <div className="tile"><b>{published.length}</b><span>Published</span></div>
        <div className="tile"><b>{posts.filter((p) => p.status === "draft").length}</b><span>Drafts</span></div>
        <div className="tile"><b>{published.reduce((n, p) => n + p.viewCount, 0)}</b><span>Views</span></div>
        <div className="tile"><b>{published.reduce((n, p) => n + p._count.comments, 0)}</b><span>Questions &amp; replies</span></div>
      </div>
      {posts.length === 0 ? <p className="muted">You have not written anything yet. <Link href="/articles/write" className="link">Start your first article</Link>.</p> : (
        <div className="table-wrap cards">
          <table className="table">
            <thead><tr><th>Title</th><th>Status</th><th>Views</th><th>Q&amp;A</th><th>Updated</th><th /></tr></thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.id}>
                  <td>{p.status === "published" ? <Link href={`/articles/${p.slug}`} className="link">{p.title}</Link> : p.title}</td>
                  <td><span className={`chip ${p.status === "published" ? "on" : ""}`}>{p.status}</span></td>
                  <td data-label="Views">{p.viewCount}</td>
                  <td data-label="Q&A">{p._count.comments}</td>
                  <td className="small muted" data-label="Updated">{p.updatedAt.toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</td>
                  <td>{p.status !== "removed" && <Link href={`/articles/edit/${p.id}`} className="link">Edit</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
