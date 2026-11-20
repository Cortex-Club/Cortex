import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/constants";
import { adminTiles } from "@/server/admin-stats";
import { fmtDate } from "@/components/ui/misc";
import { StatTiles } from "@/components/dashboard/parts";

export default async function AdminHome() {
  const v = await getViewer(); // the layout checks too, but it renders alongside this page, not before it
  if (!v) redirect("/login?next=/admin");
  if (!hasAdminAccess(v)) notFound();
  const [tiles, recent] = await Promise.all([
    adminTiles(v),
    v.perms.has("audit.view") ? db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }) : Promise.resolve([]),
  ]);
  const titles = v.roles.filter((r) => r !== "user" && ROLE_LABEL[r]).map((r) => ROLE_LABEL[r]);
  const urgent = tiles.filter((t) => t.urgent && t.n > 0);
  return (
    <div className="stack">
      <header className="admin-hello">
        <p className="eyebrow">Administration</p>
        <h1>Hello, {v.name.split(" ")[0]}</h1>
        <p className="muted">{titles.length ? titles.join(" · ") : "Officer"} · {urgent.length ? `${urgent.reduce((n, t) => n + t.n, 0)} item${urgent.reduce((n, t) => n + t.n, 0) === 1 ? "" : "s"} need your attention.` : "Nothing is waiting on you."}</p>
      </header>
      <StatTiles tiles={tiles} />
      {recent.length > 0 && (
        <section className="card">
          <div className="row between"><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", margin: 0 }} className="muted">Recent administrative actions</h2><Link href="/admin/audit" className="link small">Full audit log →</Link></div>
          <ol className="timeline">
            {recent.map((r) => <li key={r.id}><span className="mono">{r.action}</span> <span className="muted small">{r.targetType ?? ""} {r.targetId?.slice(0, 8) ?? ""} · {fmtDate(r.createdAt)}</span></li>)}
          </ol>
        </section>
      )}
    </div>
  );
}
