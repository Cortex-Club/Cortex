import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS, STAFF_PERMISSIONS } from "@/lib/permissions";
import { parseList } from "@/lib/utils";
import { QUESTION_EDIT_FIELDS } from "@/lib/join-form";
import { Act } from "@/components/ui/act";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";

export const metadata: Metadata = { title: "Platform settings" };

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export default async function PlatformSettings() {
  const v = await getViewer();
  if (!v?.perms.has("settings.manage")) notFound();
  const [questions, roles] = await Promise.all([
    db.applicationField.findMany({ where: { form: "welcome" }, orderBy: [{ sortOrder: "asc" }, { key: "asc" }] }),
    db.role.findMany({ include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } } }),
  ]);
  // Titles are names (shown on profiles, no permissions); access levels are permissions. Built-in ones are fixed in
  // code; admins add their own. An access level can only be given permissions the editor holds, so the list offers those.
  const titles = roles.filter((r) => r.kind === "title").sort((a, b) => Number(!a.isSystem) - Number(!b.isSystem) || a.name.localeCompare(b.name));
  const accessLevels = roles.filter((r) => r.kind === "access").sort((a, b) => Number(!a.isSystem) - Number(!b.isSystem) || a.permissions.length - b.permissions.length);
  const builtIn = accessLevels.filter((r) => r.isSystem);
  const custom = accessLevels.filter((r) => !r.isSystem).sort((a, b) => a.name.localeCompare(b.name));
  const staff = new Set<string>(STAFF_PERMISSIONS);
  const permOptions = Object.entries(PERMISSIONS).filter(([k]) => v.perms.has(k)).map(([value, label]) => ({ value, label: staff.has(value) ? `${label} (admin)` : label }));
  const TITLE_FIELDS: FieldDef[] = [
    { name: "name", label: "Title", required: true, placeholder: "e.g. Event Head" },
    { name: "description", label: "Description", placeholder: "What this person does" },
  ];
  const ROLE_FIELDS: FieldDef[] = [
    { name: "name", label: "Name", required: true, placeholder: "e.g. Event team" },
    { name: "description", label: "Description", placeholder: "What people with it do" },
    { name: "permissions", label: "What they can do", type: "checkboxes", options: permOptions, full: true, help: "Items marked (admin) open the admin console. Members-only features also need approved membership. You can only give what you can do yourself." },
  ];

  return (
    <div className="stack">
      <header className="set-head">
        <h1>Platform settings</h1>
        <p className="muted">Decide what people can do on the site, the titles shown on their profiles, and what new accounts are asked. To give someone an access level or a title, go to <Link className="link" href="/admin/users">Users &amp; roles</Link>.</p>
      </header>

      <dl className="keynums">
        <a className="keynum" href="#access"><dd><b>{accessLevels.length}</b></dd><dt>Access levels</dt></a>
        <a className="keynum" href="#titles"><dd><b>{titles.length}</b></dd><dt>Titles</dt></a>
        <a className="keynum" href="#welcome"><dd><b>{questions.filter((q) => q.active).length}</b></dd><dt>Welcome questions</dt></a>
      </dl>

      <section className="set-row" id="access" aria-labelledby="access-h">
        <div className="set-row-label">
          <h2 id="access-h">Access levels</h2>
          <p className="small muted">What someone can do on the site. Changes reach people on their next page load.</p>
        </div>
        <div className="set-row-body">
          <div>
            {builtIn.map((r) => (
              <div key={r.id} className="panel set-item">
                <span className="set-item-text"><b>{r.name}</b>{r.description && <span className="small muted">{r.description}</span>}</span>
                <span className="row"><span className="chip">{people(r._count.users)}</span><span className="chip">Built in</span></span>
              </div>
            ))}
            {custom.map((r) => (
              <details key={r.id} className="panel">
                <summary className="set-item"><span className="set-item-text"><b>{r.name}</b>{r.description && <span className="small muted">{r.description}</span>}</span><span className="row"><span className="chip">{people(r._count.users)}</span></span></summary>
                <div className="inner stack">
                  <AutoForm columns url={`/api/admin/roles/${r.id}`} method="PUT" submitLabel="Save access level" fields={ROLE_FIELDS} initial={{ name: r.name, description: r.description ?? "", permissions: r.permissions.map((p) => p.permission.key) }} />
                  <Act url={`/api/admin/roles/${r.id}`} method="DELETE" confirm={`Delete the access level "${r.name}"? ${r._count.users === 1 ? "1 person loses" : `${r._count.users} people lose`} what it lets them do.`} className="btn sm danger">Delete access level</Act>
                </div>
              </details>
            ))}
            <details className="panel create"><summary>New access level</summary><div className="inner">
              <AutoForm columns url="/api/admin/roles" submitLabel="Create access level" reset extra={{ kind: "access" }} successMessage="Created. Give it to people in Users & roles." fields={ROLE_FIELDS} initial={{ permissions: ["profile.edit_own", "discussion.participate", "report.create", "library.save"] }} />
            </div></details>
          </div>
        </div>
        <details className="how set-wide">
          <summary>Compare what each access level can do</summary>
          <div className="table-wrap"><table className="table"><thead><tr><th>Can…</th>{accessLevels.map((r) => <th key={r.id}>{r.name}</th>)}</tr></thead><tbody>
            {Object.entries(PERMISSIONS).map(([k, d]) => (
              <tr key={k}><td>{d}</td>{accessLevels.map((r) => <td key={r.id}>{r.permissions.some((p) => p.permission.key === k) ? <span aria-label="Yes">✓</span> : <span className="muted" aria-label="No">–</span>}</td>)}</tr>
            ))}
          </tbody></table></div>
          <p className="small muted">Visitors who aren&rsquo;t signed in can do none of these.</p>
        </details>
      </section>

      <section className="set-row" id="titles" aria-labelledby="titles-h">
        <div className="set-row-label">
          <h2 id="titles-h">Titles</h2>
          <p className="small muted">A name tag on someone&rsquo;s profile, like President or Event Head. A title gives no extra access.</p>
        </div>
        <div className="set-row-body">
          <div className="row">{titles.filter((r) => r.isSystem).map((r) => <span key={r.id} className="chip">{r.name} · {r._count.users}</span>)}</div>
          <div>
            {titles.filter((r) => !r.isSystem).map((r) => (
              <details key={r.id} className="panel">
                <summary className="set-item"><span className="set-item-text"><b>{r.name}</b>{r.description && <span className="small muted">{r.description}</span>}</span><span className="row"><span className="chip">{people(r._count.users)}</span></span></summary>
                <div className="inner stack">
                  <AutoForm columns url={`/api/admin/roles/${r.id}`} method="PUT" submitLabel="Save title" fields={TITLE_FIELDS} initial={{ name: r.name, description: r.description ?? "" }} />
                  <Act url={`/api/admin/roles/${r.id}`} method="DELETE" confirm={`Delete the title "${r.name}"? ${r._count.users === 1 ? "1 person loses" : `${r._count.users} people lose`} it.`} className="btn sm danger">Delete title</Act>
                </div>
              </details>
            ))}
            <details className="panel create"><summary>New title</summary><div className="inner">
              <AutoForm columns url="/api/admin/roles" submitLabel="Create title" reset extra={{ kind: "title" }} successMessage="Created. Give it to people in Users & roles." fields={TITLE_FIELDS} />
            </div></details>
          </div>
        </div>
      </section>

      <section className="set-row" id="welcome" aria-labelledby="welcome-h">
        <div className="set-row-label">
          <h2 id="welcome-h">Welcome questions</h2>
          <p className="small muted">Asked once, right after someone creates an account, for example &ldquo;How did you hear about CORTEX?&rdquo; Answers show in Users &amp; roles. The membership application has its own page: <Link className="link" href="/admin/join-form">Join form</Link>.</p>
        </div>
        <div className="set-row-body">
          <div>
            {questions.length === 0 && <p className="small muted">No questions yet.</p>}
            {questions.map((f) => (
              <details key={f.id} className="panel">
                <summary className="set-item"><span className="set-item-text"><b>{f.label}</b></span><span className="row">{f.required && <span className="chip">Required</span>}{!f.active && <span className="chip">Hidden</span>}</span></summary>
                <div className="inner stack">
                  <AutoForm columns url={`/api/admin/application-fields/${f.id}`} method="PUT" submitLabel="Save question" extra={{ form: f.form }} fields={QUESTION_EDIT_FIELDS} initial={{ label: f.label, help: f.help ?? "", type: f.type, options: parseList(f.options), min: f.min ?? "", max: f.max ?? "", sortOrder: f.sortOrder, required: f.required, active: f.active }} />
                  {f.active && <Act url={`/api/admin/application-fields/${f.id}`} method="DELETE" confirm="Hide this question? Answers already given are kept." className="btn sm danger">Hide question</Act>}
                </div>
              </details>
            ))}
            <details className="panel create"><summary>New question</summary><div className="inner">
              <AutoForm columns url="/api/admin/application-fields" submitLabel="Add question" reset extra={{ form: "welcome" }} initial={{ type: "select", active: true, sortOrder: questions.length }} successMessage="Question added."
                fields={[{ name: "key", label: "Short ID (a-z, 0-9, _)", required: true, help: "Used inside the site to store answers. It can’t be changed later." }, ...QUESTION_EDIT_FIELDS]} />
            </div></details>
          </div>
        </div>
      </section>
    </div>
  );
}
