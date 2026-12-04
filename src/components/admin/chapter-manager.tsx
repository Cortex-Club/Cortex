"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { confirmDialog } from "@/components/ui/confirm";

type ChapterMember = { id: string; userId: string; name: string; email: string; role: string; joinedAt: string };
type Chapter = { id: string; name: string; batch: string; description: string | null; status: string; members: ChapterMember[] };
type Account = { id: string; name: string; email: string; membershipStatus: string };

export function ChapterManager({ initialChapters, accounts }: { initialChapters: Chapter[]; accounts: Account[] }) {
  const router = useRouter();
  const [chapters, setChapters] = useState(initialChapters);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [role, setRole] = useState<"associate" | "team_lead">("associate");
  const [chapterId, setChapterId] = useState(initialChapters.find((c) => c.status === "active")?.id ?? "");

  function clearFieldError(key: string) {
    setError("");
    setFieldErrors((current) => { const next = { ...current }; delete next[key]; return next; });
  }

  async function reload() {
    const next = await api<{ items: Chapter[] }>("/api/admin/chapters");
    setChapters(next.items);
    setSelected([]);
    router.refresh();
  }

  async function createChapter(formData: FormData) {
    setBusy(true); setError(""); setFieldErrors({});
    try {
      await api("/api/admin/chapters", { body: { name: formData.get("name"), batch: formData.get("batch"), description: formData.get("description") } });
      await reload();
      (document.getElementById("chapter-create-form") as HTMLFormElement | null)?.reset();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not create this chapter.");
      setFieldErrors(e instanceof ApiError ? e.fields ?? {} : {});
    }
    finally { setBusy(false); }
  }

  async function addMembers(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chapterId || !selected.length) return;
    setBusy(true); setError(""); setFieldErrors({});
    try {
      await api(`/api/admin/chapters/${chapterId}/members`, { body: { userIds: selected, role } });
      await reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not add these community members.");
      setFieldErrors(e instanceof ApiError ? e.fields ?? {} : {});
    }
    finally { setBusy(false); }
  }

  async function removeMember(chapter: Chapter, member: ChapterMember) {
    if (null === await confirmDialog({ message: `Remove ${member.name} from ${chapter.name} (${chapter.batch})? Their account and community history stay intact.` })) return;
    setBusy(true); setError("");
    try { await api(`/api/admin/chapters/${chapter.id}/members/${member.userId}`, { method: "DELETE" }); await reload(); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Could not remove this person from the chapter."); }
    finally { setBusy(false); }
  }

  async function toggleChapter(chapter: Chapter) {
    const nextStatus = chapter.status === "active" ? "archived" : "active";
    if (nextStatus === "archived" && null === await confirmDialog({ message: `Archive ${chapter.name} (${chapter.batch})? Existing members remain in the history.` })) return;
    setBusy(true); setError("");
    try {
      await api(`/api/admin/chapters/${chapter.id}`, { method: "PUT", body: { name: chapter.name, batch: chapter.batch, description: chapter.description ?? "", status: nextStatus } });
      await reload();
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not update this chapter."); }
    finally { setBusy(false); }
  }

  const assignedIds = new Set(chapters.find((c) => c.id === chapterId)?.members.map((m) => m.userId) ?? []);
  const available = accounts.filter((a) => !assignedIds.has(a.id) && `${a.name} ${a.email}`.toLowerCase().includes(query.trim().toLowerCase()));
  const activeChapter = chapters.find((c) => c.id === chapterId && c.status === "active");

  return (
    <div className="stack chapter-manager">
      <section className="card stack" aria-labelledby="chapter-create-heading">
        <div><span className="eyebrow">New cohort</span><h2 id="chapter-create-heading" style={{ fontSize: "1.1rem", margin: "4px 0 6px" }}>Create a chapter / batch</h2><p className="small muted">A chapter is a named CORTEX community cohort. Add verified existing accounts as associates or chapter team leads; old chapter rosters remain archived for reference.</p></div>
        <form id="chapter-create-form" action={createChapter} className="grid c2">
          <div className="field"><label htmlFor="chapter-name">Chapter name</label><input id="chapter-name" name="name" className="input" placeholder="CORTEX Community" minLength={2} maxLength={80} required onChange={() => clearFieldError("name")} aria-invalid={!!fieldErrors.name} aria-describedby={fieldErrors.name ? "chapter-name-error" : undefined} />{fieldErrors.name && <span id="chapter-name-error" className="err" role="status">{fieldErrors.name}</span>}</div>
          <div className="field"><label htmlFor="chapter-batch">Batch / academic year</label><input id="chapter-batch" name="batch" className="input" placeholder="2026–27" minLength={2} maxLength={80} required onChange={() => clearFieldError("batch")} aria-invalid={!!fieldErrors.batch} aria-describedby={fieldErrors.batch ? "chapter-batch-error" : undefined} />{fieldErrors.batch && <span id="chapter-batch-error" className="err" role="status">{fieldErrors.batch}</span>}</div>
          <div className="field" style={{ gridColumn: "1 / -1" }}><label htmlFor="chapter-description">Description (optional)</label><textarea id="chapter-description" name="description" className="input" rows={2} maxLength={1000} placeholder="A short note about this cohort" onChange={() => clearFieldError("description")} aria-invalid={!!fieldErrors.description} aria-describedby={fieldErrors.description ? "chapter-description-error" : undefined} />{fieldErrors.description && <span id="chapter-description-error" className="err" role="status">{fieldErrors.description}</span>}</div>
          <div><button className="btn primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Create chapter"}</button></div>
        </form>
      </section>

      {error && <p role="alert" className="alert">{error}</p>}

      <section className="card stack" aria-labelledby="chapter-add-heading">
        <div><span className="eyebrow">Community roster</span><h2 id="chapter-add-heading" style={{ fontSize: "1.1rem", margin: "4px 0 6px" }}>Add people to a chapter</h2><p className="small muted">Only verified, active accounts can be added. Learners added as associates receive Community member access. Team Lead here is a chapter appointment; division-scoped lead permissions remain managed under Users &amp; roles.</p></div>
        {!chapters.some((c) => c.status === "active") ? <p className="small muted">Create an active chapter first.</p> : <form className="stack" onSubmit={addMembers}>
          <div className="grid c2">
            <div className="field"><label htmlFor="target-chapter">Chapter / batch</label><select id="target-chapter" className="input" value={chapterId} onChange={(e) => { setChapterId(e.target.value); setSelected([]); clearFieldError("chapterId"); }} aria-invalid={!!fieldErrors.chapterId} aria-describedby={fieldErrors.chapterId ? "chapter-target-error" : undefined}><option value="">Choose a chapter</option>{chapters.filter((c) => c.status === "active").map((c) => <option key={c.id} value={c.id}>{c.name} · {c.batch}</option>)}</select>{fieldErrors.chapterId && <span id="chapter-target-error" className="err" role="status">{fieldErrors.chapterId}</span>}</div>
            <div className="field"><label htmlFor="chapter-role">Chapter role</label><select id="chapter-role" className="input" value={role} onChange={(e) => { setRole(e.target.value as typeof role); clearFieldError("role"); }} aria-invalid={!!fieldErrors.role} aria-describedby={fieldErrors.role ? "chapter-role-error" : undefined}><option value="associate">Associate</option><option value="team_lead">Team Lead</option></select>{fieldErrors.role && <span id="chapter-role-error" className="err" role="status">{fieldErrors.role}</span>}</div>
          </div>
          <div className="field"><label htmlFor="chapter-search">Find a learner or community member</label><input id="chapter-search" className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email" /></div>
          <div className="chapter-account-list" role="group" aria-label="Available accounts" aria-invalid={!!fieldErrors.userIds} aria-describedby={fieldErrors.userIds ? "chapter-members-error" : undefined}>
            {!available.length && <span className="small muted">No matching verified accounts in the current list.</span>}
            {available.slice(0, 80).map((account) => {
              const checked = selected.includes(account.id);
              return <label className="chapter-account" key={account.id}><input type="checkbox" checked={checked} aria-invalid={!!fieldErrors.userIds} aria-describedby={fieldErrors.userIds ? "chapter-members-error" : undefined} onChange={(e) => { setSelected((items) => e.target.checked ? [...items, account.id] : items.filter((id) => id !== account.id)); clearFieldError("userIds"); }} /><span><b>{account.name}</b><small>{[account.email, account.membershipStatus === "approved" ? "Community member" : "Learner"].filter(Boolean).join(" · ")}</small></span></label>;
            })}
            {available.length > 80 && <span className="small muted">Showing the first 80 matches. Refine the search to find other accounts.</span>}
          </div>
          {fieldErrors.userIds && <span id="chapter-members-error" className="err" role="status">{fieldErrors.userIds}</span>}
          <div className="row"><button type="submit" className="btn primary" disabled={busy || !activeChapter || !selected.length}>{busy ? "Updating…" : `Add ${selected.length || "selected"} to chapter`}</button><span className="small muted">{selected.length} selected</span></div>
        </form>}
      </section>

      <section className="stack" aria-label="Existing chapters">
        <div className="row between"><h2 style={{ fontSize: "1.1rem", margin: 0 }}>Chapters and batches</h2><span className="small muted">{chapters.length} total</span></div>
        {!chapters.length && <div className="empty">No chapters have been created yet.</div>}
        {chapters.map((chapter) => <details className="panel" key={chapter.id}>
          <summary><span><b>{chapter.name}</b> <span className="muted small">· {chapter.batch} · {chapter.members.length} active</span> <span className={`chip ${chapter.status === "active" ? "on" : ""}`}>{chapter.status}</span></span></summary>
          <div className="inner stack">
            {chapter.description && <p className="small muted">{chapter.description}</p>}
            <div className="row"><button type="button" className="btn sm" onClick={() => void toggleChapter(chapter)} disabled={busy}>{chapter.status === "active" ? "Archive chapter" : "Reactivate chapter"}</button></div>
            {chapter.members.length ? <div className="chapter-member-list">{chapter.members.map((member) => <div className="chapter-member" key={member.id}><div><b>{member.name}</b><div className="small muted">{[member.email, member.role === "team_lead" ? "Chapter Team Lead" : "Associate"].filter(Boolean).join(" · ")}</div></div><button type="button" className="btn sm danger" onClick={() => void removeMember(chapter, member)} disabled={busy}>Remove from chapter</button></div>)}</div> : <p className="small muted">No active associates in this batch.</p>}
          </div>
        </details>)}
      </section>
    </div>
  );
}
