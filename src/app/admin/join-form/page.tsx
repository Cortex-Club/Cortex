import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { QUESTION_TYPES } from "@/lib/constants";
import { JOIN_STEPS, QUESTION_EDIT_FIELDS, joinFields, joinStepOf } from "@/lib/join-form";
import { parseList } from "@/lib/utils";
import { getSetting } from "@/server/site";
import { Act } from "@/components/ui/act";
import { fmtDateTime } from "@/components/ui/misc";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";

export const metadata: Metadata = { title: "Join form" };

const HINT: Record<string, string> = { text: "Short answer", email: "name@example.com", url: "https://", tel: "Phone number", number: "Number", date: "dd / mm / yyyy", list: "Type an answer and press Enter" };

/** A still picture of the control the applicant gets, like a form builder shows it. */
function Mock({ f }: { f: FieldDef }) {
  const opts = (f.options ?? []).map((o) => o.label);
  if (f.type === "radio" || f.type === "checkboxes")
    return <ul className="fb-choices">{opts.map((o) => <li key={o}><span className={f.type === "radio" ? "fb-radio" : "fb-box"} aria-hidden="true" />{o}</li>)}</ul>;
  if (f.type === "checkbox") return <ul className="fb-choices"><li><span className="fb-box" aria-hidden="true" />Yes</li></ul>;
  if (f.type === "select" || f.type === "tags")
    return (
      <div className="fb-select-wrap">
        <div className="fb-input fb-select"><span>{f.placeholder ?? "Choose"}</span><span aria-hidden="true">▾</span></div>
        {opts.length > 0 && <p className="small muted">{opts.length} {opts.length === 1 ? "option" : "options"}: {opts.slice(0, 6).join(", ")}{opts.length > 6 ? "…" : ""}</p>}
      </div>
    );
  if (f.type === "textarea") return <div className="fb-input fb-para">Long answer</div>;
  return <div className="fb-input">{f.placeholder ?? HINT[f.type ?? "text"] ?? "Answer"}</div>;
}

export default async function JoinFormBuilder({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const v = await getViewer();
  if (!v?.perms.has("settings.manage")) notFound();
  const preview = (await searchParams).view === "preview";
  const [join, divisions, questions] = await Promise.all([
    getSetting("join"),
    db.division.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.applicationField.findMany({ where: { form: "join" }, orderBy: [{ sortOrder: "asc" }, { key: "asc" }] }),
  ]);
  const shown = questions.filter((q) => q.active);
  const hidden = questions.filter((q) => !q.active);
  const fields = joinFields(divisions, shown);
  const byKey = new Map(questions.map((q) => [`answers.${q.key}`, q]));
  const open = join.applicationsOpen;
  const closesLater = !!join.closesAt && Date.parse(join.closesAt) > Date.now();
  const { closesAt: _closes, ...joinRest } = join;
  void _closes;
  // ↑ / ↓ swap a question with its neighbour on the same step, then save the whole order.
  const ids = questions.map((q) => q.id);
  const swapped = (a: string, b: string) => ids.map((id) => (id === a ? b : id === b ? a : id));

  const editor = (q: (typeof questions)[number], prev?: string, next?: string) => (
    <div className="fb-tools">
    {q.active && (
      <div className="row fb-move">
        {prev ? <Act url="/api/admin/application-fields/reorder" body={{ ids: swapped(q.id, prev) }} className="btn sm">↑ Up</Act> : <button type="button" className="btn sm" disabled>↑ Up</button>}
        {next ? <Act url="/api/admin/application-fields/reorder" body={{ ids: swapped(q.id, next) }} className="btn sm">↓ Down</Act> : <button type="button" className="btn sm" disabled>↓ Down</button>}
        <Act url={`/api/admin/application-fields/${q.id}/copy`} confirm="Make a copy of this question? The copy starts hidden, under Hidden questions, so you can edit it before it goes on the form." className="btn sm">Copy</Act>
      </div>
    )}
    <details className="fb-edit">
      <summary className="btn sm">Edit question</summary>
      <div className="stack fb-edit-body">
        <AutoForm columns url={`/api/admin/application-fields/${q.id}`} method="PUT" submitLabel="Save question" extra={{ form: "join" }} fields={QUESTION_EDIT_FIELDS}
          initial={{ label: q.label, help: q.help ?? "", type: q.type, options: parseList(q.options), min: q.min ?? "", max: q.max ?? "", sortOrder: q.sortOrder, required: q.required, active: q.active }} />
        {q.active && <Act url={`/api/admin/application-fields/${q.id}`} method="DELETE" confirm="Hide this question from the form? Answers already given are kept." className="btn sm danger">Hide from form</Act>}
      </div>
    </details>
    </div>
  );

  return (
    <div className="fb">
      <header className="fb-top">
        <div>
          <h1 className="admin-title">Join form</h1>
          <p className="small muted">The membership application, laid out the way applicants see it.</p>
        </div>
        <div className="row">
          <span className={`chip ${open ? "solid" : ""}`}>{open ? "Live" : "Not published"}</span>
          {v.perms.has("site.manage") && (
            <Act url="/api/admin/site/join" method="PUT" body={{ ...joinRest, applicationsOpen: !open, closesAt: closesLater ? join.closesAt : null }} className={open ? "btn sm" : "btn primary sm"}
              confirm={open ? "Unpublish the form? The Join page will stop taking applications." : "Publish the form? Anyone with a verified account can apply on the Join page."}>
              {open ? "Unpublish form" : "Publish form"}
            </Act>
          )}
        </div>
      </header>

      <nav className="tabs" aria-label="Join form">
        <Link href="/admin/join-form" aria-current={preview ? undefined : "page"}>Edit</Link>
        <Link href="/admin/join-form?view=preview" aria-current={preview ? "page" : undefined}>Preview</Link>
      </nav>

      {join.closesAt && <p className="small muted fb-closes">{closesLater ? (open ? "Closes" : "Set to close") : "Closed"} automatically on <b>{fmtDateTime(join.closesAt)}</b> IST{!closesLater && !open ? ". Publishing again clears this date." : "."}</p>}

      {preview ? (
        <div className="stack">
          <p className="small muted">Exactly what applicants {open ? "see now" : "will see once you publish"}. Fill it in to check it: submitting runs every check and sends nothing.</p>
          <div className="card fb-preview">
            <h2 style={{ fontSize: "1.1rem" }}>Membership application</h2>
            <AutoForm columns preview url="/api/membership" submitLabel="Submit application" fields={fields} steps={JOIN_STEPS} />
          </div>
        </div>
      ) : (
        <div className="fb-paper">
          <section className="fb-card fb-head">
            <h2>Membership application</h2>
            <p className="muted">{fields.length} questions in {JOIN_STEPS.length} steps. <span className="fb-req">*</span> means required.</p>
            {v.perms.has("site.manage") && (
              <details className="fb-edit fb-settings">
                <summary className="btn sm">Closing date</summary>
                <AutoForm url="/api/admin/site/join" method="PUT" submitLabel="Save closing date" extra={joinRest} initial={{ closesAt: join.closesAt ?? "" }}
                  fields={[{ name: "closesAt", label: "Stop taking applications on (your time)", type: "datetime-local", help: "At this time the form unpublishes itself. Leave empty to keep it open until you press Unpublish." }]} />
              </details>
            )}
          </section>

          {JOIN_STEPS.map((s, i) => (
            <Fragment key={s.title}>
              <div className="fb-step"><span>Step {i + 1} of {JOIN_STEPS.length}</span><h3>{s.title}</h3></div>
              {fields.filter((f) => joinStepOf(f.name) === i).map((f, _, onStep) => {
                const q = byKey.get(f.name);
                const mine = onStep.filter((x) => byKey.has(x.name)).map((x) => byKey.get(x.name)!.id); // this step's own questions, in order
                const at = q ? mine.indexOf(q.id) : -1;
                return (
                  <article key={f.name} className={`fb-card fb-q${q ? "" : " is-fixed"}`}>
                    <div className="fb-q-head">
                      <h4>{f.label}{f.required && <span className="fb-req" aria-label="required"> *</span>}</h4>
                      <span className="chip">{q ? QUESTION_TYPES[q.type as keyof typeof QUESTION_TYPES] ?? q.type : "Built in"}</span>
                    </div>
                    {f.help && <p className="small muted">{f.help}</p>}
                    <Mock f={f} />
                    {q ? <div className="fb-q-actions">{editor(q, mine[at - 1], mine[at + 1])}</div> : <p className="small muted fb-q-actions">Every applicant answers this one, so it can&rsquo;t be changed.</p>}
                  </article>
                );
              })}
            </Fragment>
          ))}

          <section className="fb-card fb-add">
            <h3>Add a question</h3>
            <p className="small muted">New questions go at the end of the {JOIN_STEPS.at(-1)!.title} step. Move them with ↑ Up and ↓ Down.</p>
            <AutoForm columns url="/api/admin/application-fields" submitLabel="Add question" reset extra={{ form: "join" }} successMessage="Question added."
              initial={{ type: "text", active: true, sortOrder: (questions.at(-1)?.sortOrder ?? 0) + 1 }}
              fields={[{ name: "key", label: "Short name (a-z, 0-9, _)", required: true, help: "Used to store the answers. Can't be changed later." }, ...QUESTION_EDIT_FIELDS]} />
          </section>

          {hidden.length > 0 && (
            <section className="stack">
              <div className="fb-step"><span>Not on the form</span><h3>Hidden questions</h3></div>
              <p className="small muted">Old answers to these are kept. Tick &ldquo;Shown on the form&rdquo; to bring one back.</p>
              {hidden.map((q) => (
                <article key={q.id} className="fb-card fb-q is-fixed">
                  <div className="fb-q-head"><h4>{q.label}</h4><span className="chip">Hidden</span></div>
                  <div className="fb-q-actions">{editor(q)}</div>
                </article>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
