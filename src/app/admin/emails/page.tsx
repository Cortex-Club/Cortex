import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { FilterForm, Pagination } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Email outbox" };

const STATUSES = ["queued", "sent", "failed"] as const;

export default async function Emails({ searchParams }: { searchParams: Promise<{ status?: string; to?: string; page?: string }> }) {
  const v = await getViewer();
  if (!v?.perms.has("settings.manage")) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = STATUSES.find((s) => s === sp.status);
  const to = sp.to?.trim().toLowerCase() || undefined;
  const where = { ...(status ? { status } : {}), ...(to ? { toEmail: { contains: to } } : {}) };
  const [rows, total, failed] = await Promise.all([
    // Never the body: verification and reset emails carry live sign-in tokens.
    db.emailOutbox.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50, select: { id: true, toEmail: true, template: true, subject: true, status: true, attempts: true, lastError: true, createdAt: true, sentAt: true } }),
    db.emailOutbox.count({ where }),
    db.emailOutbox.count({ where: { status: "failed" } }),
  ]);
  return (
    <div className="stack">
      <h1 className="admin-title">Email outbox</h1>
      <details className="how"><summary>How this works</summary><p>Every email the platform sends, newest first. {failed > 0 ? `${failed} failed to send; check the SMTP settings.` : "Nothing has failed."} Message bodies are not shown because they contain sign-in links.</p></details>
      <FilterForm action="/admin/emails" active={!!(sp.status || sp.to)}>
        <div className="field"><label htmlFor="status">Status</label>
          <select id="status" name="status" className="input" defaultValue={status ?? ""}><option value="">All</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="field grow"><label htmlFor="to">Recipient contains</label><input id="to" name="to" className="input" defaultValue={sp.to ?? ""} /></div>
      </FilterForm>
      <div className="table-wrap"><table className="table"><thead><tr><th>Created</th><th>To</th><th>Email</th><th>Status</th><th>Tries</th><th>Error</th></tr></thead><tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="small" style={{ whiteSpace: "nowrap" }}>{r.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Kolkata" })}</td>
            <td className="small" style={{ overflowWrap: "break-word" }}>{r.toEmail}</td>
            <td><span className="mono small">{r.template}</span><br /><span className="small muted">{r.subject}</span></td>
            <td><span className={`chip ${r.status === "sent" ? "on" : ""}`}>{r.status}</span>{r.sentAt && <div className="small muted">{r.sentAt.toLocaleString("en-GB", { timeZone: "Asia/Kolkata" })}</div>}</td>
            <td className="small">{r.attempts}</td>
            <td className="small mono muted" style={{ maxWidth: 300, overflowWrap: "break-word" }}>{r.lastError ?? ""}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={6} className="muted">No emails.</td></tr>}
      </tbody></table></div>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 50))} base="/admin/emails" params={{ status, to: sp.to }} />
    </div>
  );
}
