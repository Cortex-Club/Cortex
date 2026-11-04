import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Teams & projects" };

export default async function TeamsAdmin() {
  const v = await getViewer();
  if (!v?.perms.has("team.moderate")) notFound();
  const rows = await db.team.findMany({ orderBy: { updatedAt: "desc" }, include: { creator: { select: { profile: { select: { displayName: true } } } }, _count: { select: { members: true } }, problem: { select: { title: true } } } });
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Teams &amp; projects</h1>
      <div className="table-wrap"><table className="table"><thead><tr><th>Team</th><th>Creator</th><th>Challenge</th><th>Status</th><th>Members</th><th>Updated</th><th /></tr></thead><tbody>
        {rows.map((t) => (
          <tr key={t.id}>
            <td><Link href={`/teams/${t.slug}`} className="link">{t.name}</Link></td>
            <td>{t.creator.profile?.displayName}</td>
            <td>{t.problem?.title ?? "—"}</td>
            <td><span className={`chip ${t.status === "recruiting" ? "solid" : t.status === "active" ? "on" : ""}`}>{t.status}</span></td>
            <td>{t._count.members}/{t.maxSize}</td>
            <td>{fmtDate(t.updatedAt)}</td>
            <td>{t.status !== "archived" && <Act url={`/api/admin/teams/${t.id}/archive`} confirm={`Archive “${t.name}”?`} className="btn sm danger">Archive</Act>}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={7} className="muted">No teams yet.</td></tr>}
      </tbody></table></div>
      <p className="small muted">Project submissions are reviewed under <Link href="/admin/problems" className="link">Problem Lab</Link>.</p>
    </div>
  );
}
