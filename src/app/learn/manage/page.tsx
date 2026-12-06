import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Manage roadmaps" };
export const dynamic = "force-dynamic";

export default async function ManageRoadmaps() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/learn/manage");
  const all = v.perms.has("roadmap.manage");
  if (!all && !(v.perms.has("roadmap.manage_division") && v.isLead)) notFound();
  const rows = await db.roadmap.findMany({ where: all ? {} : { divisionId: { in: v.leadDivisionIds } }, orderBy: { updatedAt: "desc" }, include: { division: true } });
  return (
    <>
      <PageHead eyebrow="Learning Hub" title="Manage roadmaps" actions={<Link href="/learn/manage/new" className="btn primary">New roadmap</Link>}>
        {all ? "You can manage every roadmap." : "You can manage roadmaps belonging to your division."}
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <div className="table-wrap cards">
          <table className="table">
            <thead><tr><th>Title</th><th>Topic</th><th>Division</th><th>Status</th><th>Updated</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.title}</b></td><td>{r.topic}</td><td>{r.division?.name ?? "Society-wide"}</td>
                  <td><span className={`chip ${r.status === "published" ? "on" : ""}`}>{r.status}</span></td>
                  <td>{fmtDate(r.updatedAt)}</td>
                  <td><Link href={`/learn/manage/${r.id}`} className="link">Edit</Link> · <Link href={`/learn/${r.slug}`} className="link">View</Link></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="muted">No roadmaps yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
