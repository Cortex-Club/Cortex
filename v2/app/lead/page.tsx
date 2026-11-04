import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Avatar, fmtDate } from "@/components/ui/misc";
import { PageHead } from "~/components/ui/page-head";

export const metadata: Metadata = { title: "Division lead", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LeadDashboard() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/lead");
  if (!v.isLead) notFound();
  const divisions = await db.division.findMany({ where: { id: { in: v.leadDivisionIds } } });
  const data = await Promise.all(
    divisions.map(async (d) => ({
      d,
      roadmaps: await db.roadmap.findMany({ where: { divisionId: d.id }, orderBy: { updatedAt: "desc" } }),
      members: await db.profile.findMany({ where: { divisionId: d.id, user: { membershipStatus: "approved", accountStatus: "active" } }, orderBy: { displayName: "asc" } }),
    })),
  );
  const canRoadmaps = v.perms.has("roadmap.manage_division");
  return (
    <>
      <PageHead eyebrow="Division lead" title="Your division" actions={canRoadmaps ? <Link href="/learn/manage/new" className="btn primary">New roadmap</Link> : undefined}>
        You can manage learning roadmaps that belong to your division. Platform-wide settings, moderation and role changes remain with administrators.
      </PageHead>
      <div className="container stack" style={{ paddingBottom: 80 }}>
        {data.map(({ d, roadmaps, members }) => (
          <section key={d.id} className="stack" aria-labelledby={`d-${d.id}`}>
            <h2 id={`d-${d.id}`}>{d.name}</h2>
            {d.description && <p className="muted">{d.description}</p>}
            <div className="grid c2" style={{ alignItems: "start" }}>
              <div className="card">
                <h3>Division roadmaps</h3>
                {roadmaps.length === 0 ? <p className="small muted">None yet. Create the first one.</p> : (
                  <ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                    {roadmaps.map((r) => <li key={r.id} className="row between"><span>{r.title} <span className={`chip ${r.status === "published" ? "on" : ""}`}>{r.status}</span> <span className="muted">· {fmtDate(r.updatedAt)}</span></span><Link href={`/learn/manage/${r.id}`} className="link">Edit</Link></li>)}
                  </ul>
                )}
              </div>
              <div className="card">
                <h3>Members · {members.length}</h3>
                {members.length === 0 ? <p className="small muted">No members have chosen this division yet.</p> : (
                  <div className="stack">{members.map((m) => <Link key={m.id} href={`/members/${m.slug}`} className="row" style={{ gap: 10 }}><Avatar name={m.displayName} src={m.avatarUrl} /><span className="small">{m.displayName}<span className="muted"> · {[m.branch, m.academicYear].filter(Boolean).join(" · ")}</span></span></Link>)}</div>
                )}
              </div>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
