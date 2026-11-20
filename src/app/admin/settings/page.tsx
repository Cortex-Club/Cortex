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
  // Roles are built-in (fixed in code) or editable: Junior officers plus any an admin created. Editable roles can only
  // be given permissions the editor holds, so the list offers just those.
  const editable = roles.filter((r) => !r.isSystem).sort((a, b) => Number(!a.key.startsWith("junior_")) - Number(!b.key.startsWith("junior_")) || a.name.localeCompare(b.name));
  const staff = new Set<string>(STAFF_PERMISSIONS);
  const permOptions = Object.entries(PERMISSIONS).filter(([k]) => v.perms.has(k)).map(([value, label]) => ({ value, label: staff.has(value) ? `${label} (admin)` : label }));
  const ROLE_FIELDS: FieldDef[] = [
    { name: "name", label: "Role name", required: true, placeholder: "e.g. Event Head" },
    { name: "description", label: "Description", placeholder: "What this person does" },
    { name: "permissions", label: "Permissions", type: "checkboxes", options: permOptions, full: true, help: "\"(admin)\" permissions open the admin console. Members-only features also need approved membership." },
  ];
  const smtp = !!process.env.SMTP_HOST;
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Platform settings</h1>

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
            <details className="panel"><summary>Add a question</summary><div className="inner">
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

      <section className="card stack" aria-labelledby="roles">
        <h2 id="roles" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Roles you can edit</h2>
        <p className="small muted">Junior officers and roles you create. Assign them in <a className="link" href="/admin/users">Users &amp; roles</a>; a role&apos;s holders get its permissions on their next page load. You can only give a role permissions you hold yourself.</p>
        {editable.length === 0 && <p className="small muted">No editable roles yet.</p>}
        {editable.map((r) => (
          <details key={r.id} className="panel">
            <summary><b>{r.name}</b> <span className="mono small muted">{r.key}</span> <span className="chip">{r._count.users} {r._count.users === 1 ? "holder" : "holders"}</span> <span className="chip">{r.permissions.length} permissions</span></summary>
            <div className="inner stack">
              <AutoForm columns url={`/api/admin/roles/${r.id}`} method="PUT" submitLabel="Save role" fields={ROLE_FIELDS} initial={{ name: r.name, description: r.description ?? "", permissions: r.permissions.map((p) => p.permission.key) }} />
              <Act url={`/api/admin/roles/${r.id}`} method="DELETE" confirm={`Delete the role "${r.name}"? ${r._count.users} ${r._count.users === 1 ? "person loses" : "people lose"} it and its permissions.`} className="btn sm danger">Delete role</Act>
            </div>
          </details>
        ))}
        <details className="panel"><summary>Create a role</summary><div className="inner">
          <AutoForm columns url="/api/admin/roles" submitLabel="Create role" reset successMessage="Role created. Assign it in Users & roles." fields={ROLE_FIELDS} initial={{ permissions: ["profile.edit_own", "discussion.participate", "report.create", "library.save"] }} />
        </div></details>
      </section>

      <section className="card stack" aria-labelledby="rbac">
        <h2 id="rbac" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Roles &amp; permissions</h2>
        <p className="small muted">Enforced on the server for every request. Defined in <span className="mono">src/lib/permissions.ts</span> and stored in the database, so new roles or permissions can be added without changing the enforcement code.</p>
        <div className="table-wrap"><table className="table"><thead><tr><th>Permission</th>{roles.map((r) => <th key={r.id}>{r.name}</th>)}</tr></thead><tbody>
          {Object.entries(PERMISSIONS).map(([k, d]) => (
            <tr key={k}><td><span className="mono">{k}</span><div className="small muted">{d}</div></td>{roles.map((r) => <td key={r.id}>{r.permissions.some((p) => p.permission.key === k) ? "●" : ""}</td>)}</tr>
          ))}
        </tbody></table></div>
        <p className="small muted">{DEFAULT_ROLES.length} built-in roles (fixed in code) and {editable.length} editable. Visitors are anonymous and hold none of these permissions.</p>
      </section>
    </div>
  );
}
