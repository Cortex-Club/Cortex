import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";
import { Avatar } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Team page" };

export default async function Leadership() {
  const v = await getViewer();
  if (!v?.perms.has("site.manage")) notFound();
  const [rows, divisions, profiles] = await Promise.all([
    db.leadershipEntry.findMany({ orderBy: [{ year: "desc" }, { group: "asc" }, { sortOrder: "asc" }] }),
    db.division.findMany({ orderBy: { sortOrder: "asc" } }),
    db.profile.findMany({ where: { isPublic: true, user: { accountStatus: "active", emailVerifiedAt: { not: null } } }, select: { slug: true, displayName: true, branch: true, academicYear: true, avatarUrl: true }, orderBy: { displayName: "asc" } }),
  ]);
  // Type a username or name: the browser filters this list as you type (a native <datalist>).
  const profileOptions = profiles.map((p) => ({ value: p.slug, label: `${p.displayName}${p.branch || p.academicYear ? ` · ${[p.branch, p.academicYear].filter(Boolean).join(" · ")}` : ""}` }));
  const bySlug = new Map(profiles.map((p) => [p.slug, p]));
  const thisYear = new Date().getFullYear();
  const yearField: FieldDef = { name: "year", label: "Team year", type: "number", required: true, help: "The session that starts this year. Add next year's team early: it shows as Upcoming on /team and replaces the homepage team when its year begins." };
  const fields: FieldDef[] = [
    yearField,
    { name: "group", label: "Group", type: "select", required: true, options: [{ value: "leadership", label: "Society leadership" }, { value: "division_lead", label: "Division lead" }, { value: "member", label: "Team member" }] },
    { name: "title", label: "Role / title", required: true },
    { name: "profileSlug", label: "Link a person by username", placeholder: "Start typing a username or name", suggestions: profileOptions, help: "Their name, photo, GitHub, X and interests come from their profile, and the title above shows as a tag on it." },
    { name: "name", label: "Display name if no account is linked", help: "Leave blank when assigning a profile above." },
    { name: "divisionId", label: "Division", type: "select", options: divisions.map((d) => ({ value: d.id, label: d.name })) },
    { name: "photoUrl", label: "Card photo", type: "image", help: "Shown on the team card, even after linking an account. Leave empty to use their profile photo." },
    { name: "bio", label: "Bio if no account is linked", type: "textarea", rows: 2 },
    { name: "githubUrl", label: "GitHub if no account is linked", type: "url" },
    { name: "xUrl", label: "X if no account is linked", type: "url" },
    { name: "linkedinUrl", label: "LinkedIn if no account is linked", type: "url" },
    { name: "sortOrder", label: "Sort order", type: "number" },
    { name: "visible", label: "Show on the website", type: "checkbox" },
  ];
  const positionFields: FieldDef[] = [
    yearField,
    { name: "group", label: "Position group", type: "select", required: true, options: [{ value: "leadership", label: "Society leadership" }, { value: "division_lead", label: "Division lead" }, { value: "member", label: "Team position" }] },
    { name: "title", label: "Position title", required: true },
    { name: "divisionId", label: "Division (for division leads)", type: "select", options: divisions.map((d) => ({ value: d.id, label: d.name })) },
    { name: "sortOrder", label: "Display order", type: "number" },
    { name: "visible", label: "Show on the website", type: "checkbox" },
  ];
  return (
    <div className="stack">
      <h1 className="admin-title">Team page</h1>
      <details className="how"><summary>How this works</summary><p>Manage each year's team. The current year's team is shown on the homepage; every year is on <a className="link" href="/team">/team</a>. Assign a person's active public account to a position to show their name, photo, GitHub, X and interests from their profile. Create a vacant position before recruitment, or vacate a filled position to keep the slot visible. Vacating revokes linked officer or division-lead access.</p></details>
      <details className="panel create"><summary>Create a vacant position</summary><div className="inner"><AutoForm columns sticky url="/api/admin/positions" submitLabel="Create position" reset initial={{ year: thisYear, group: "leadership", visible: true, sortOrder: rows.length }} fields={positionFields} successMessage="Vacant position created." /></div></details>
      <details className="panel create"><summary>Add a person</summary><div className="inner"><AutoForm columns sticky url="/api/admin/leadership" submitLabel="Add" reset initial={{ year: thisYear, group: "leadership", visible: true, sortOrder: 0 }} fields={fields} successMessage="Added." /></div></details>
      {rows.map((r) => (
        <details key={r.id} className="panel">
          <summary><span>{r.profileSlug && <Avatar name={r.name} src={bySlug.get(r.profileSlug)?.avatarUrl} />}<b>{r.name}</b> {r.profileSlug ? <span className="chip on">Linked @{r.profileSlug}</span> : r.name !== "Vacant" && <span className="chip">Not linked</span>} <span className="chip">{r.year}</span> <span className="muted small">{r.title} · {r.group.replace("_", " ")}</span> {!r.visible && <span className="chip">hidden</span>}</span></summary>
          <div className="inner stack">
            <AutoForm columns sticky url={`/api/admin/leadership/${r.id}`} method="PUT" submitLabel="Save" fields={fields}
              initial={{ year: r.year, group: r.group, name: r.name, title: r.title, divisionId: r.divisionId ?? "", photoUrl: r.photoUrl ?? "", bio: r.bio ?? "", profileSlug: r.profileSlug ?? "", githubUrl: r.githubUrl ?? "", xUrl: r.xUrl ?? "", linkedinUrl: r.linkedinUrl ?? "", sortOrder: r.sortOrder, visible: r.visible }} />
            <div className="row">{r.name !== "Vacant" && <Act url={`/api/admin/leadership/${r.id}/vacate`} confirm={`Vacate “${r.title}” and revoke any linked officer or division lead role?`} className="btn sm">Vacate position</Act>}
            <Act url={`/api/admin/leadership/${r.id}`} method="DELETE" confirm="Remove this entry?" className="btn sm danger">Remove</Act></div>
          </div>
        </details>
      ))}
    </div>
  );
}
