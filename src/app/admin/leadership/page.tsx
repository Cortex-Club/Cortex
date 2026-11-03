import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";

export const metadata: Metadata = { title: "Team page" };

export default async function Leadership() {
  const v = await getViewer();
  if (!v?.perms.has("site.manage")) notFound();
  const [rows, divisions] = await Promise.all([db.leadershipEntry.findMany({ orderBy: [{ group: "asc" }, { sortOrder: "asc" }] }), db.division.findMany({ orderBy: { sortOrder: "asc" } })]);
  const fields: FieldDef[] = [
    { name: "group", label: "Group", type: "select", required: true, options: [{ value: "leadership", label: "Society leadership" }, { value: "division_lead", label: "Division lead" }, { value: "member", label: "Team member" }] },
    { name: "name", label: "Name", required: true },
    { name: "title", label: "Role / title", required: true },
    { name: "divisionId", label: "Division", type: "select", options: divisions.map((d) => ({ value: d.id, label: d.name })) },
    { name: "photoUrl", label: "Photo", type: "image" },
    { name: "bio", label: "Responsibilities / bio", type: "textarea", rows: 2 },
    { name: "profileSlug", label: "Link to member profile (slug)" },
    { name: "githubUrl", label: "GitHub URL", type: "url" },
    { name: "xUrl", label: "X URL", type: "url" },
    { name: "linkedinUrl", label: "LinkedIn URL", type: "url" },
    { name: "sortOrder", label: "Sort order", type: "number" },
    { name: "visible", label: "Show on the website", type: "checkbox" },
  ];
  const positionFields: FieldDef[] = [
    { name: "group", label: "Position group", type: "select", required: true, options: [{ value: "leadership", label: "Society leadership" }, { value: "division_lead", label: "Division lead" }, { value: "member", label: "Team position" }] },
    { name: "title", label: "Position title", required: true },
    { name: "divisionId", label: "Division (for division leads)", type: "select", options: divisions.map((d) => ({ value: d.id, label: d.name })) },
    { name: "sortOrder", label: "Display order", type: "number" },
    { name: "visible", label: "Show on the website", type: "checkbox" },
  ];
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Team page</h1>
      <p className="muted small">Manage the positions and people shown on the homepage. Create a vacant position before recruitment, add a person when it is filled, or vacate an existing position to keep the slot visible. Vacating revokes linked officer or division-lead access.</p>
      <details className="panel"><summary>Create a vacant position</summary><div className="inner"><AutoForm columns url="/api/admin/positions" submitLabel="Create position" reset initial={{ group: "leadership", visible: true, sortOrder: rows.length }} fields={positionFields} successMessage="Vacant position created." /></div></details>
      <details className="panel"><summary>Add a person</summary><div className="inner"><AutoForm columns url="/api/admin/leadership" submitLabel="Add" reset initial={{ group: "leadership", visible: true, sortOrder: 0 }} fields={fields} successMessage="Added." /></div></details>
      {rows.map((r) => (
        <details key={r.id} className="panel">
          <summary><span><b>{r.name}</b> <span className="muted small">{r.title} · {r.group.replace("_", " ")}</span> {!r.visible && <span className="chip">hidden</span>}</span></summary>
          <div className="inner stack">
            <AutoForm columns url={`/api/admin/leadership/${r.id}`} method="PUT" submitLabel="Save" fields={fields}
              initial={{ group: r.group, name: r.name, title: r.title, divisionId: r.divisionId ?? "", photoUrl: r.photoUrl ?? "", bio: r.bio ?? "", profileSlug: r.profileSlug ?? "", githubUrl: r.githubUrl ?? "", xUrl: r.xUrl ?? "", linkedinUrl: r.linkedinUrl ?? "", sortOrder: r.sortOrder, visible: r.visible }} />
            {r.name !== "Vacant" && <Act url={`/api/admin/leadership/${r.id}/vacate`} confirm={`Vacate “${r.title}” and revoke any linked officer or division lead role?`} className="btn sm">Vacate position</Act>}
            <Act url={`/api/admin/leadership/${r.id}`} method="DELETE" confirm="Remove this entry?" className="btn sm danger">Remove</Act>
          </div>
        </details>
      ))}
    </div>
  );
}
