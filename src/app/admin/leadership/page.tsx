import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";
import { Avatar } from "@/components/ui/misc";
import { parseList } from "@/lib/utils";
import { TeamEntryForm, type TeamPerson } from "./team-entry-form";

export const metadata: Metadata = { title: "Team page" };

export default async function Leadership() {
  const v = await getViewer();
  if (!v?.perms.has("site.manage")) notFound();
  const [rows, divisions, profiles] = await Promise.all([
    db.leadershipEntry.findMany({ orderBy: [{ year: "desc" }, { group: "asc" }, { sortOrder: "asc" }] }),
    db.division.findMany({ orderBy: { sortOrder: "asc" } }),
    db.profile.findMany({ where: { isPublic: true, user: { accountStatus: "active", emailVerifiedAt: { not: null } } }, select: { slug: true, displayName: true, branch: true, academicYear: true, avatarUrl: true, bio: true, githubUrl: true, xUrl: true, linkedinUrl: true, interests: true, division: { select: { name: true } } }, orderBy: { displayName: "asc" } }),
  ]);
  // Keep the complete person list visible; each row shows the photo so the right person is easy to spot.
  const profileOptions = profiles.map((p) => ({ value: p.slug, label: p.displayName, sub: ["@" + p.slug, p.branch, p.academicYear].filter(Boolean).join(" · "), avatar: p.avatarUrl }));
  const people: Record<string, TeamPerson> = Object.fromEntries(profiles.map((p) => [p.slug, { displayName: p.displayName, avatarUrl: p.avatarUrl, bio: p.bio, branch: p.branch, academicYear: p.academicYear, githubUrl: p.githubUrl, xUrl: p.xUrl, linkedinUrl: p.linkedinUrl, interests: parseList(p.interests), division: p.division?.name ?? null }]));
  const divisionNames = Object.fromEntries(divisions.map((d) => [d.id, d.name]));
  const divisionOptions = divisions.map((d) => ({ value: d.id, label: d.name }));
  const divisionField: FieldDef = { name: "divisionId", label: "Division", type: "combo", options: divisionOptions, none: "No division", create: { url: "/api/admin/divisions", field: "name", returns: "id", noun: "division" }, help: "Type a new name to add a division." };
  const titleOptions = [...new Set(rows.map((r) => r.title))].sort().map((t) => ({ value: t, label: t }));
  const bySlug = new Map(profiles.map((p) => [p.slug, p]));
  const thisYear = new Date().getFullYear();
  const yearField: FieldDef = { name: "year", label: "Team year", type: "number", required: true, help: "The session that starts this year. Add next year's team early: it shows as Upcoming on /team and replaces the homepage team when its year begins." };
  const fields: FieldDef[] = [
    { name: "profileSlug", label: "Person", type: "combo", options: profileOptions, none: "No account linked", placeholder: "Choose a person", section: "Who", help: "Their name, photo, bio, links and interests come from their profile." },
    { name: "photoUrl", label: "Card photo", type: "image", help: "Shown on the team card, even after linking an account. Leave empty to use their profile photo." },
    { name: "name", label: "Display name if no account is linked", help: "Leave blank when a person is linked above." },
    { name: "title", label: "Role / title", type: "combo", required: true, options: titleOptions, creatable: true, placeholder: "Pick or type a title", section: "Position" },
    { name: "group", label: "Group", type: "select", required: true, options: [{ value: "leadership", label: "Society leadership" }, { value: "division_lead", label: "Division lead" }, { value: "member", label: "Team member" }] },
    divisionField,
    yearField,
    { name: "bio", label: "Bio if no account is linked", type: "textarea", rows: 2, section: "If no account is linked" },
    { name: "githubUrl", label: "GitHub if no account is linked", type: "url" },
    { name: "xUrl", label: "X if no account is linked", type: "url" },
    { name: "linkedinUrl", label: "LinkedIn if no account is linked", type: "url" },
    { name: "sortOrder", label: "Sort order", type: "number", section: "Display" },
    { name: "visible", label: "Show on the website", type: "checkbox" },
  ];
  const positionFields: FieldDef[] = [
    yearField,
    { name: "group", label: "Position group", type: "select", required: true, options: [{ value: "leadership", label: "Society leadership" }, { value: "division_lead", label: "Division lead" }, { value: "member", label: "Team position" }] },
    { name: "title", label: "Position title", required: true },
    { ...divisionField, label: "Division (for division leads)" },
    { name: "sortOrder", label: "Display order", type: "number" },
    { name: "visible", label: "Show on the website", type: "checkbox" },
  ];
  return (
    <div className="stack">
      <h1 className="admin-title">Team page</h1>
      <details className="how"><summary>How this works</summary><p>Manage each year's team. The current year's team is shown on the homepage; every year is on <a className="link" href="/team">/team</a>. Assign a person's active public account to a position to show their name, photo, GitHub, X and interests from their profile. Create a vacant position before recruitment, or vacate a filled position to keep the slot visible. Vacating revokes linked officer or division-lead access.</p></details>
      <details className="panel create"><summary>Create a vacant position</summary><div className="inner"><AutoForm columns url="/api/admin/positions" submitLabel="Create position" reset initial={{ year: thisYear, group: "leadership", visible: true, sortOrder: rows.length }} fields={positionFields} successMessage="Vacant position created." /></div></details>
      <details className="panel create"><summary>Add a person</summary><div className="inner"><TeamEntryForm people={people} divisions={divisionNames} columns url="/api/admin/leadership" submitLabel="Add" reset initial={{ year: thisYear, group: "leadership", visible: true, sortOrder: 0 }} fields={fields} successMessage="Added." /></div></details>
      {rows.map((r) => (
        <details key={r.id} className="panel">
          <summary><span>{r.profileSlug && <Avatar name={r.name} src={bySlug.get(r.profileSlug)?.avatarUrl} />}<b>{r.name}</b> {r.profileSlug ? <span className="chip on">Linked @{r.profileSlug}</span> : r.name !== "Vacant" && <span className="chip">Not linked</span>} <span className="chip">{r.year}</span> <span className="muted small">{r.title} · {r.group.replace("_", " ")}</span> {!r.visible && <span className="chip">hidden</span>}</span></summary>
          <div className="inner stack">
            <TeamEntryForm people={people} divisions={divisionNames} columns url={`/api/admin/leadership/${r.id}`} method="PUT" submitLabel="Save" fields={fields}
              initial={{ year: r.year, group: r.group, name: r.name, title: r.title, divisionId: r.divisionId ?? "", photoUrl: r.photoUrl ?? "", bio: r.bio ?? "", profileSlug: r.profileSlug ?? "", githubUrl: r.githubUrl ?? "", xUrl: r.xUrl ?? "", linkedinUrl: r.linkedinUrl ?? "", sortOrder: r.sortOrder, visible: r.visible }} />
            <div className="row">{r.name !== "Vacant" && <Act url={`/api/admin/leadership/${r.id}/vacate`} confirm={`Vacate “${r.title}” and revoke any linked officer or division lead role?`} className="btn sm">Vacate position</Act>}
            <Act url={`/api/admin/leadership/${r.id}`} method="DELETE" confirm="Remove this entry?" className="btn sm danger">Remove</Act></div>
          </div>
        </details>
      ))}
    </div>
  );
}
