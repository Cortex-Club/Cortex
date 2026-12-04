import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import { FilterForm, Pagination } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Audit log" };

export default async function Audit({ searchParams }: { searchParams: Promise<{ action?: string; page?: string }> }) {
  const v = await getViewer();
  if (!v?.perms.has("audit.view")) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = sp.action ? { action: { startsWith: sp.action } } : {};
  const [rows, total] = await Promise.all([db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 }), db.auditLog.count({ where })]);
  const actors = new Map((await db.profile.findMany({ where: { userId: { in: rows.map((r) => r.actorId).filter(Boolean) as string[] } }, select: { userId: true, displayName: true } })).map((p) => [p.userId, p.displayName]));
  return (
    <div className="stack">
      <h1 className="admin-title">Audit log</h1>
      <p className="muted small">Every role change, membership decision, moderation action and content-management change is recorded here. Entries cannot be edited.</p>
      <FilterForm action="/admin/audit" active={!!sp.action}>
        <div className="field grow"><label htmlFor="action">Action starts with</label>
          <select id="action" name="action" className="input" defaultValue={sp.action ?? ""}><option value="">All</option>{["role", "membership", "user", "post", "comment", "report", "resource", "roadmap", "problem", "team", "site", "announcement", "leadership", "division", "taxonomy"].map((a) => <option key={a}>{a}</option>)}</select></div>
      </FilterForm>
      <div className="table-wrap"><table className="table"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="small" style={{ whiteSpace: "nowrap" }}>{r.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Kolkata" })}</td>
            <td>{r.actorId ? actors.get(r.actorId) ?? r.actorId.slice(0, 8) : "system"}</td>
            <td className="mono">{r.action}</td>
            <td className="small muted">{r.targetType} {r.targetId?.slice(0, 10)}</td>
            <td className="small mono muted" style={{ maxWidth: 340, overflowWrap: "break-word" }}>{Object.keys(parseJson(r.meta, {})).length ? r.meta : ""}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={5} className="muted">No entries.</td></tr>}
      </tbody></table></div>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 50))} base="/admin/audit" params={{ action: sp.action }} />
    </div>
  );
}
