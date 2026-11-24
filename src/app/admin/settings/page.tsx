import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS, DEFAULT_ROLES, STAFF_PERMISSIONS } from "@/lib/permissions";
import { parseList } from "@/lib/utils";
import { QUESTION_TYPES } from "@/lib/constants";
import { Act } from "@/components/ui/act";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";
import { fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Platform settings" };

const FIELD_DEF: FieldDef[] = [
  { name: "label", label: "Question", required: true },
  { name: "help", label: "Help text" },
  { name: "type", label: "Answer type", type: "select", options: Object.entries(QUESTION_TYPES).map(([value, label]) => ({ value, label })), required: true },
  { name: "options", label: "Options (dropdown, radio buttons, checkboxes)", type: "list", help: "Comma-separated." },
  { name: "min", label: "Minimum", type: "number", help: "Characters for text, the lowest value for numbers, boxes to tick for checkboxes. Empty = no limit." },
  { name: "max", label: "Maximum", type: "number", help: "Same units as the minimum. Empty = no limit (text stops at 2000 characters)." },
  { name: "sortOrder", label: "Order", type: "number" },
  { name: "required", label: "Required", type: "checkbox" },
  { name: "active", label: "Shown on the form", type: "checkbox" },
];

export default async function PlatformSettings() {
  const v = await getViewer();
  if (!v?.perms.has("settings.manage")) notFound();
  const [fields, failed, queued, sentCount, roles] = await Promise.all([
    db.applicationField.findMany({ orderBy: { sortOrder: "asc" } }),
    db.emailOutbox.findMany({ where: { status: "failed" }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.emailOutbox.count({ where: { status: "queued" } }),
    db.emailOutbox.count({ where: { status: "sent" } }),
    db.role.findMany({ include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } } }),
  ]);
  // Titles are names (shown on profiles, no permissions); access levels are permissions. Built-in ones are fixed in
  // code; admins add their own. An access level can only be given permissions the editor holds, so the list offers those.
  const titles = roles.filter((r) => r.kind === "title").sort((a, b) => Number(!a.isSystem) - Number(!b.isSystem) || a.name.localeCompare(b.name));
  const accessLevels = roles.filter((r) => r.kind === "access");
  const editable = accessLevels.filter((r) => !r.isSystem).sort((a, b) => a.name.localeCompare(b.name));
  const staff = new Set<string>(STAFF_PERMISSIONS);
  const permOptions = Object.entries(PERMISSIONS).filter(([k]) => v.perms.has(k)).map(([value, label]) => ({ value, label: staff.has(value) ? `${label} (admin)` : label }));
  const TITLE_FIELDS: FieldDef[] = [
    { name: "name", label: "Title", required: true, placeholder: "e.g. Event Head" },
    { name: "description", label: "Description", placeholder: "What this person does" },
  ];
  const ROLE_FIELDS: FieldDef[] = [
    { name: "name", label: "Access level name", required: true, placeholder: "e.g. Event team" },
    { name: "description", label: "Description", placeholder: "What this person does" },
    { name: "permissions", label: "Permissions", type: "checkboxes", options: permOptions, full: true, help: "\"(admin)\" permissions open the admin console. Members-only features also need approved membership." },
  ];
  const smtp = !!process.env.SMTP_HOST;
  return (
    <div className="stack">
      <h1 className="admin-title">Platform settings</h1>

      {([
        { form: "join", title: "Membership application questions", text: "The core fields (name, branch, year, interests, skills, division, GitHub, X, projects, motivation) are fixed. Add, edit, reorder or deactivate the extra questions here; answers are stored with each application. To stop or start hiring, use \"Open membership applications now\" under Website → Join." },
        { form: "welcome", title: "Welcome questions for new accounts", text: "Asked once, right after someone signs up (with Google, GitHub or email), after username, photo, branch, year, skills and interests. For example: how did you hear about CORTEX? Answers are shown to admins on Users & roles." },
      ] as const).map((g) => {
        const list = fields.filter((f) => f.form === g.form);
        return (
          <section key={g.form} className="card stack" aria-labelledby={`app-f-${g.form}`}>
            <h2 id={`app-f-${g.form}`} style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>{g.title}</h2>
            <p className="small muted">{g.text}</p>
            {list.length === 0 && <p className="small muted">No questions yet.</p>}
            {list.map((f) => (
              <details key={f.id} className="panel">
                <summary><span><b>{f.label}</b> <span className="muted small mono">{f.key}</span> {f.required && <span className="chip">required</span>} {!f.active && <span className="chip">inactive</span>}</span></summary>
                <div className="inner stack">
                  <AutoForm columns url={`/api/admin/application-fields/${f.id}`} method="PUT" submitLabel="Save" extra={{ form: f.form }} fields={FIELD_DEF} initial={{ label: f.label, help: f.help ?? "", type: f.type, options: parseList(f.options), min: f.min ?? "", max: f.max ?? "", sortOrder: f.sortOrder, required: f.required, active: f.active }} />
                  {f.active && <Act url={`/api/admin/application-fields/${f.id}`} method="DELETE" confirm="Deactivate this question? Past answers are kept." className="btn sm danger">Deactivate</Act>}
                </div>
              </details>
            ))}
            <details className="panel create"><summary>Add a question</summary><div className="inner">
              <AutoForm columns url="/api/admin/application-fields" submitLabel="Add question" reset extra={{ form: g.form }} initial={{ type: g.form === "welcome" ? "select" : "text", active: true, sortOrder: list.length }} successMessage="Question added."
                fields={[{ name: "key", label: "Key (a-z, 0-9, _)", required: true, help: "Used internally; cannot be changed later." }, ...FIELD_DEF]} />
            </div></details>
          </section>
        );
      })}

      <section className="card stack" aria-labelledby="mail">
        <h2 id="mail" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Email delivery</h2>
        <p className="small">Transport: <b>{smtp ? "SMTP configured" : "Not configured — emails are only logged to the server console"}</b> · {sentCount} sent · {queued} queued for retry · {failed.length} failed</p>
        {failed.length > 0 && <div className="table-wrap"><table className="table"><thead><tr><th>To</th><th>Template</th><th>Attempts</th><th>Last error</th><th>When</th></tr></thead><tbody>
          {failed.map((e) => <tr key={e.id}><td>{e.toEmail}</td><td>{e.template}</td><td>{e.attempts}</td><td className="small">{e.lastError}</td><td>{fmtDate(e.createdAt)}</td></tr>)}
        </tbody></table></div>}
      </section>

      <section className="card stack" aria-labelledby="titles">
        <h2 id="titles" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Titles</h2>
        <p className="small muted">What someone is called, shown as a tag on their profile. A title gives no access: what they can do is their access level, below. Give both in <a className="link" href="/admin/users">Users &amp; roles</a>.</p>
        <div className="row">{titles.filter((r) => r.isSystem).map((r) => <span key={r.id} className="chip">{r.name} · {r._count.users}</span>)}</div>
        {titles.filter((r) => !r.isSystem).map((r) => (
          <details key={r.id} className="panel">
            <summary><b>{r.name}</b> <span className="chip">{r._count.users} {r._count.users === 1 ? "holder" : "holders"}</span></summary>
            <div className="inner stack">
              <AutoForm columns url={`/api/admin/roles/${r.id}`} method="PUT" submitLabel="Save title" fields={TITLE_FIELDS} initial={{ name: r.name, description: r.description ?? "" }} />
              <Act url={`/api/admin/roles/${r.id}`} method="DELETE" confirm={`Delete the title "${r.name}"? ${r._count.users} ${r._count.users === 1 ? "person loses" : "people lose"} it.`} className="btn sm danger">Delete title</Act>
            </div>
          </details>
        ))}
        <details className="panel create"><summary>Create a title</summary><div className="inner">
          <AutoForm columns url="/api/admin/roles" submitLabel="Create title" reset extra={{ kind: "title" }} successMessage="Title created. Give it in Users & roles." fields={TITLE_FIELDS} />
        </div></details>
      </section>

      <section className="card stack" aria-labelledby="roles">
        <h2 id="roles" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Access levels you can edit</h2>
        <p className="small muted">What someone can do on the website. Give them in <a className="link" href="/admin/users">Users &amp; roles</a>; holders get the permissions on their next page load. You can only give an access level permissions you hold yourself.</p>
        {editable.length === 0 && <p className="small muted">No custom access levels yet. Built-in ones: Administrator (everything), Event registrations, Team Lead.</p>}
        {editable.map((r) => (
          <details key={r.id} className="panel">
            <summary><b>{r.name}</b> <span className="chip">{r._count.users} {r._count.users === 1 ? "holder" : "holders"}</span> <span className="chip">{r.permissions.length} permissions</span></summary>
            <div className="inner stack">
              <AutoForm columns url={`/api/admin/roles/${r.id}`} method="PUT" submitLabel="Save access level" fields={ROLE_FIELDS} initial={{ name: r.name, description: r.description ?? "", permissions: r.permissions.map((p) => p.permission.key) }} />
              <Act url={`/api/admin/roles/${r.id}`} method="DELETE" confirm={`Delete the access level "${r.name}"? ${r._count.users} ${r._count.users === 1 ? "person loses" : "people lose"} its permissions.`} className="btn sm danger">Delete access level</Act>
            </div>
          </details>
        ))}
        <details className="panel create"><summary>Create an access level</summary><div className="inner">
          <AutoForm columns url="/api/admin/roles" submitLabel="Create access level" reset extra={{ kind: "access" }} successMessage="Access level created. Give it in Users & roles." fields={ROLE_FIELDS} initial={{ permissions: ["profile.edit_own", "discussion.participate", "report.create", "library.save"] }} />
        </div></details>
      </section>

      <section className="card stack" aria-labelledby="rbac">
        <h2 id="rbac" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Access levels &amp; permissions</h2>
        <p className="small muted">Enforced on the server for every request. Defined in <span className="mono">src/lib/permissions.ts</span> and stored in the database, so new roles or permissions can be added without changing the enforcement code.</p>
        <div className="table-wrap"><table className="table"><thead><tr><th>Permission</th>{accessLevels.map((r) => <th key={r.id}>{r.name}</th>)}</tr></thead><tbody>
          {Object.entries(PERMISSIONS).map(([k, d]) => (
            <tr key={k}><td><span className="mono">{k}</span><div className="small muted">{d}</div></td>{accessLevels.map((r) => <td key={r.id}>{r.permissions.some((p) => p.permission.key === k) ? "●" : ""}</td>)}</tr>
          ))}
        </tbody></table></div>
        <p className="small muted">{DEFAULT_ROLES.filter((r) => r.kind === "access").length} built-in access levels (fixed in code) and {editable.length} custom. Visitors are anonymous and hold none of these permissions.</p>
      </section>
    </div>
  );
}
