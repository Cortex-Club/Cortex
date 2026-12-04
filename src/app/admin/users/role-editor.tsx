"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { Combobox, type ComboOption } from "@/components/ui/combobox";
import { confirmDialog } from "@/components/ui/confirm";

export type HeldRole = { key: string; kind: string; divisionId: string | null };
const LEAD = ["cortex_team_lead", "division_lead"];
const MEMBER = "@member"; // not a role: approved Community membership with no extra access
const TEAM = "@team"; // not a role either: a Community member placed in a division (their profile's division)

/** The access level someone has now, as one choice: the strongest role they hold, else membership, else none. */
function currentAccess(held: HeldRole[], access: ComboOption[], member: boolean, inDivision: boolean) {
  const keys = new Set(held.filter((h) => h.kind === "access").map((h) => h.key));
  if (keys.has("admin")) return "admin";
  if (LEAD.some((k) => keys.has(k))) return "cortex_team_lead";
  const other = access.find((a) => keys.has(a.value));
  return other ? other.value : member ? (inDivision ? TEAM : MEMBER) : "";
}

/**
 * Title, access level and division as three dropdowns that start on what the person has now, saved together.
 * Saving is the same grant/revoke calls the old buttons made, so every server rule still applies (no self-promotion,
 * permissions you hold yourself, at least one admin, team leads must be members). New grants go first and removals
 * after, so a change of admin never leaves a gap. Only the parts that changed are touched: someone with two titles
 * keeps the second unless the title is changed here.
 */
export function RoleEditor({ userId, name, held, membership, profileDivision, titles, access, divisions, can }: {
  userId: string;
  name: string;
  held: HeldRole[];
  membership: string;
  profileDivision: string | null; // the division on their profile (Team member)
  titles: ComboOption[];
  access: ComboOption[]; // assignable access roles (admin, event registrations, custom); team lead is added here
  divisions: ComboOption[];
  can: { createTitle: boolean; createDivision: boolean; membership: boolean };
}) {
  const router = useRouter();
  const member = membership === "approved";
  const heldTitles = held.filter((h) => h.kind === "title").map((h) => h.key);
  const heldAccess = held.filter((h) => h.kind === "access" && h.key !== "user" && h.key !== "member" && h.key !== "associate");
  const lead = held.find((h) => LEAD.includes(h.key));
  const startAccess = currentAccess(held, access, member, !!profileDivision);
  const start = { title: heldTitles[0] ?? "", access: startAccess, division: lead?.divisionId ?? (startAccess === MEMBER || startAccess === "" ? "" : profileDivision ?? "") };
  const [title, setTitle] = useState(start.title);
  const [level, setLevel] = useState(start.access);
  const [division, setDivision] = useState(start.division);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const titleKeys = new Set(titles.map((t) => t.value));

  const levels: ComboOption[] = [
    { value: MEMBER, label: "Community member", sub: "Approved member; no admin access" },
    { value: TEAM, label: "Team member", sub: "Community member in a division: pick it below" },
    { value: "cortex_team_lead", label: "Team lead", sub: "Runs their division: pick it below" },
    ...access,
  ];
  const needsDivision = level === "cortex_team_lead" || level === TEAM;
  // Admins and other access levels may also belong to a division (optional), so it can be set or cleared there too.
  const showDivision = level !== "" && level !== MEMBER;
  const changed = title !== start.title || level !== start.access || (showDivision && division !== start.division);

  function clearFieldError(key: string) {
    setMsg(null);
    setFieldErrors((current) => { const next = { ...current }; delete next[key]; return next; });
  }

  const roles = (action: "grant" | "revoke", role: string, divisionId?: string | null) =>
    api(`/api/admin/users/${userId}/roles`, { method: "POST", body: { action, role, divisionId: divisionId ?? null } });

  async function save() {
    setMsg(null);
    setFieldErrors({});
    if (needsDivision && !division) {
      setFieldErrors({ divisionId: level === TEAM ? "Choose their division." : "Choose the division they lead." });
      return;
    }
    // Membership changes email the person and are hard to undo, so they are confirmed first.
    let revokeReason: string | null = null;
    if (level !== start.access) {
      if (level === "" && member) {
        revokeReason = await confirmDialog({ message: `Remove ${name}'s Community membership too? They become a Learner and are emailed.`, reason: "Reason (emailed to them):", confirmLabel: "Remove membership", danger: true });
        if (revokeReason === null) return;
      }
      if ((level === MEMBER || needsDivision) && !member) {
        if (membership !== "none") {
          const text = `Their membership application is ${membership}. Decide it in Applications first.`;
          setFieldErrors({ access: text });
          setMsg({ ok: false, text });
          return;
        }
        if (await confirmDialog({ message: `Confirm ${name} has completed the audition and should be selected as a Community member?`, confirmLabel: "Add as member" }) === null) return;
      }
    }
    setBusy(true);
    try {
      if (title !== start.title) {
        let key = title;
        if (key && !titleKeys.has(key)) key = (await api<{ key: string }>("/api/admin/roles", { method: "POST", body: { kind: "title", name: key } })).key;
        if (key && !heldTitles.includes(key)) await roles("grant", key);
        for (const old of heldTitles) if (old !== key) await roles("revoke", old);
      }
      if (level !== start.access || (showDivision && division !== start.division)) {
        if ((level === MEMBER || needsDivision) && !member) await api(`/api/admin/users/${userId}/membership/add`, { method: "POST", body: {} });
        const keep = (h: HeldRole) => (level === "cortex_team_lead" ? h.key === "cortex_team_lead" && h.divisionId === division : h.key === level);
        if (level && level !== MEMBER && level !== TEAM && !heldAccess.some(keep)) await roles("grant", level, level === "cortex_team_lead" ? division : null);
        for (const h of heldAccess) if (!keep(h)) await roles("revoke", h.key, h.divisionId);
        // Their profile division follows the picker: the one they are in or lead, none for plain members and Learners.
        const profileTo = showDivision ? division || null : null;
        if (profileTo !== profileDivision) await api(`/api/admin/users/${userId}/profile`, { method: "PATCH", body: { divisionId: profileTo } });
        if (revokeReason !== null) await api(`/api/admin/users/${userId}/membership/revoke`, { method: "POST", body: { reason: revokeReason || undefined } });
      }
      setMsg({ ok: true, text: "Saved." });
      router.refresh();
    } catch (e) {
      // Steps already done stay done (each is its own request); the refresh shows where things now stand.
      setFieldErrors(e instanceof ApiError ? e.fields ?? {} : {});
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : "Network problem. Please try again." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="role-editor">
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`title-${userId}`}>Title</label>
          <Combobox id={`title-${userId}`} value={title} onChange={(v) => { setTitle(String(v)); clearFieldError("title"); }} options={titles} none="None" creatable={can.createTitle} placeholder={can.createTitle ? "None, or type a title" : "None"} invalid={!!fieldErrors.title} describedBy={fieldErrors.title ? `title-error-${userId}` : undefined} />
          {fieldErrors.title && <span id={`title-error-${userId}`} className="err" role="status">{fieldErrors.title}</span>}
          <span className="help">Shown on their profile and team card. Gives no access.{can.createTitle ? " Pick one or type your own, e.g. Design Head." : ""}</span>
        </div>
        <div className="field">
          <label htmlFor={`access-${userId}`}>Access level</label>
          <Combobox id={`access-${userId}`} value={level} onChange={(v) => { setLevel(String(v)); clearFieldError("access"); }} options={levels} none="None (Learner, no access)" placeholder="None" invalid={!!fieldErrors.access} describedBy={fieldErrors.access ? `access-error-${userId}` : undefined} />
          {fieldErrors.access && <span id={`access-error-${userId}`} className="err" role="status">{fieldErrors.access}</span>}
          <span className="help">What they can do on the website. Not shown publicly.</span>
        </div>
        {showDivision && (
          <div className="field">
            <label htmlFor={`division-${userId}`}>{level === TEAM ? "Their division" : level === "cortex_team_lead" ? "Division they lead" : "Division (optional)"}</label>
            <Combobox id={`division-${userId}`} value={division} onChange={(v) => { setDivision(String(v)); clearFieldError("divisionId"); }} options={divisions} placeholder={needsDivision ? "Choose a division" : "No division"} none={needsDivision ? undefined : "No division"}
              create={can.createDivision ? { url: "/api/admin/divisions", field: "name", returns: "id", noun: "division" } : undefined} invalid={!!fieldErrors.divisionId} describedBy={fieldErrors.divisionId ? `division-error-${userId}` : undefined} />
            {fieldErrors.divisionId && <span id={`division-error-${userId}`} className="err" role="status">{fieldErrors.divisionId}</span>}
            {can.createDivision && <span className="help">Type a new name to add a division (it appears on the homepage).</span>}
          </div>
        )}
      </div>
      <div className="row form-actions" style={{ marginTop: 14 }}>
        <button type="button" className="btn primary sm" disabled={!changed || busy} aria-busy={busy || undefined} onClick={save}>{busy ? "Saving…" : "Save title and access"}</button>
        {changed && !busy && <button type="button" className="btn sm" onClick={() => { setTitle(start.title); setLevel(start.access); setDivision(start.division); setMsg(null); }}>Undo changes</button>}
        <span className={`small ${msg?.ok ? "form-note ok" : "err"}`} role="status">{msg?.text}</span>
      </div>
    </div>
  );
}
