import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMIC_YEARS, BRANCHES } from "@/lib/constants";
import { parseList } from "@/lib/utils";
import { getSetting } from "@/server/site";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";
import { fmtDate } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";
import { JsonLd } from "@/components/seo/json-ld";
import { SiteFooter } from "@/components/site/footer";

// Shown on the page and as FAQPage structured data: answer engines quote questions and answers like these directly.
// Each answer must stay true to the rest of this page; edit both together.
const FAQ: [string, string][] = [
  ["What is CORTEX?", "CORTEX is a college-wide AI-focused society at Dronacharya College of Engineering, Gurugram, for students interested in artificial intelligence, software, data and technology. It runs events, a Learning Hub of roadmaps, research resources, coding challenges and student teams."],
  ["Who can join CORTEX?", "Students from every branch and year who are interested in AI, software, data or technology are welcome to learn with CORTEX. Anyone can create a free Learner account to explore roadmaps, resources, challenges and events."],
  ["What is the difference between an account and Community membership?", "A Learner account lets you learn, save resources and register for events. Community membership is a separate, selective pathway with auditions; members can publish articles, suggest challenges and create teams. An account or an application alone does not make someone a Community member."],
  ["When do membership applications open?", "A new application window opens after a session ends, when current third-year members move into fourth year, or when a Community position becomes vacant. The Apply button appears on this page while a window is open."],
  ["How does selection work?", "Create an account, verify your email and submit the membership application while a window is open. Selection includes auditions, and CORTEX contacts applicants about audition arrangements and the outcome."],
  ["Do I need to be a member to attend CORTEX events?", "No. Event registration is open to visitors; members and Learner accounts are not required unless an event says otherwise."],
];

// Admin question types → form controls ("checkbox" questions are a group of boxes; "phone" is a tel input).
const QUESTION_FIELD: Record<string, FieldDef["type"]> = { text: "text", textarea: "textarea", number: "number", email: "email", url: "url", phone: "tel", date: "date", select: "select", radio: "radio", checkbox: "checkboxes" };

// The application in four steps. Admin questions (answers.<key>, from the detailed_join_form migration) are placed
// by key; any question an admin adds later goes on the last step.
const JOIN_STEPS = [
  { title: "About you", fields: ["fullName", "branch", "academicYear", "collegeEmail", "answers.phone", "answers.roll_number"] },
  { title: "Skills", fields: ["preferredDivisionId", "interests", "skills", "answers.role", "answers.expertise_level", "answers.expertise", "answers.achievements"] },
  { title: "Experience", fields: ["githubUrl", "xUrl", "answers.linkedin", "answers.portfolio", "experience", "answers.previous_roles", "answers.helped_others", "answers.teamwork", "answers.unique"] },
  { title: "Commitment", fields: ["motivation", "answers.idea", "answers.hours_per_week", "answers.commitment_duration", "answers.availability", "answers.offline_events", "answers.other_commitments", "answers.agreement"] },
];

export const metadata: Metadata = { title: "Join CORTEX", description: "CORTEX welcomes interested students from every branch. Learn how Community membership auditions work and when applications open." };
export const dynamic = "force-dynamic";

export default async function JoinPage() {
  const v = await getViewer();
  const [join, divisions, extra] = await Promise.all([
    getSetting("join"),
    db.division.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.applicationField.findMany({ where: { active: true, form: "join" }, orderBy: { sortOrder: "asc" } }),
  ]);
  const [app, profile] = v
    ? await Promise.all([db.membershipApplication.findFirst({ where: { userId: v.id }, orderBy: { createdAt: "desc" } }), db.profile.findUnique({ where: { userId: v.id } })])
    : [null, null];

  const fields: FieldDef[] = [
    { name: "fullName", label: "Full name", required: true },
    { name: "branch", label: "Branch", type: "select", options: BRANCHES.map((b) => ({ value: b, label: b })), required: true },
    { name: "academicYear", label: "Academic year", type: "select", options: ACADEMIC_YEARS.map((b) => ({ value: b, label: b })), required: true },
    { name: "collegeEmail", label: "College email (if you have one)", type: "email" },
    { name: "preferredDivisionId", label: "Preferred division", type: "select", options: divisions.map((d) => ({ value: d.id, label: d.name })), placeholder: "No preference" },
    { name: "interests", label: "Technical interests", type: "list", required: true, placeholder: "e.g. NLP, computer vision" },
    { name: "skills", label: "Skills", type: "list", placeholder: "e.g. Python, SQL, PyTorch" },
    { name: "githubUrl", label: "GitHub profile", type: "url", placeholder: "https://github.com/you" },
    { name: "xUrl", label: "X profile", type: "url", placeholder: "https://x.com/you" },
    { name: "experience", label: "Projects you have built", type: "textarea", rows: 4, full: true, help: "For each: the problem, your role, the tools you used and the result." },
    { name: "motivation", label: "Why do you want to join CORTEX?", type: "textarea", rows: 5, required: true, full: true, help: "At least 30 characters." },
    ...extra.map((f): FieldDef => ({ name: `answers.${f.key}`, label: f.label, help: f.help ?? undefined, required: f.required, type: QUESTION_FIELD[f.type] ?? "text", full: f.type === "textarea" || f.type === "radio" || f.type === "checkbox", min: f.min, max: f.max, options: parseList(f.options).map((o) => ({ value: o, label: o })) })),
  ];

  return (
    <>
      <PageHead eyebrow="A college-wide community" title="Join CORTEX">Students from every branch who are interested in AI, software, data or technology are welcome to learn with CORTEX. Community membership is a separate selective pathway with auditions. Applications open after a session ends, when current third-year members move into fourth year, or when a Community position becomes vacant. An account or application alone does not make someone a Community member.</PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) 360px", gap: 48, alignItems: "start" }}>
          <div>
            {!v && (
              <div className="card stack">
                <h2 style={{ fontSize: "1.1rem" }}>Start with an account</h2>
                <p className="muted">{join.applicationsOpen ? "Create an account, verify your email and apply for this audition round." : "Applications are currently closed. You can still create an account to explore and learn on CORTEX."}</p>
                <div className="row"><Link href="/register" className="btn primary">Create account</Link><Link href="/login?next=/join" className="btn">Sign in</Link></div>
              </div>
            )}
            {v && !v.emailVerified && (
              <div className="card stack"><h2 style={{ fontSize: "1.1rem" }}>Verify your email first</h2><p className="muted">{join.applicationsOpen ? "A verified email is required to apply for this audition round." : "Verify your email now so your account is ready when the next membership window opens."}</p><Link href="/verify-email" className="btn primary">Verify email</Link></div>
            )}
            {v?.emailVerified && v.membership === "approved" && (
              <div className="card stack"><h2 style={{ fontSize: "1.1rem" }}>You are a CORTEX Community member 🎉</h2><p className="muted">Approved {app?.decidedAt ? fmtDate(app.decidedAt) : ""}. Head to your dashboard to write, propose challenges or build a team.</p><Link href="/dashboard" className="btn primary">Open dashboard</Link></div>
            )}
            {v?.emailVerified && v.membership === "pending" && (
              <div className="card stack"><span className="chip solid" style={{ alignSelf: "start" }}>In selection</span><h2 style={{ fontSize: "1.1rem" }}>Your application is in</h2><p className="muted">Submitted {app ? fmtDate(app.createdAt) : ""}. CORTEX will contact you about audition arrangements and the selection outcome.</p></div>
            )}
            {v?.emailVerified && (v.membership === "none" || v.membership === "rejected") && !join.applicationsOpen && (
              <div className="card stack admissions-closed"><span className="chip" style={{ alignSelf: "start" }}>Applications closed</span><h2 style={{ fontSize: "1.1rem" }}>When applications open</h2><p className="muted">A new window opens after a session ends, as current third-year members move into fourth year, or when a Community position becomes vacant. Selection includes auditions. The Apply Now button will appear when the next window is open.</p><Link href="/members" className="btn">Explore the community</Link></div>
            )}
            {v?.emailVerified && join.applicationsOpen && (v.membership === "none" || v.membership === "rejected") && (
              <div className="card">
                {v.membership === "rejected" && app && <div className="alert">Your previous application was not approved{app.reviewNote ? `: ${app.reviewNote}` : "."} You are welcome to apply again.</div>}
                <h2 style={{ fontSize: "1.1rem" }}>Membership application</h2>
                <AutoForm
                  columns
                  url="/api/membership"
                  submitLabel="Submit application"
                  successMessage="Application submitted. CORTEX will contact you about audition arrangements and the selection outcome."
                  initial={{ fullName: profile?.displayName ?? "", branch: profile?.branch ?? "", academicYear: profile?.academicYear ?? "", interests: parseList(profile?.interests), skills: parseList(profile?.skills), githubUrl: profile?.githubUrl ?? "", xUrl: profile?.xUrl ?? "" }}
                  fields={fields}
                  steps={JOIN_STEPS}
                />
              </div>
            )}
          </div>
          <aside className="stack">
            <div className="card"><h3>Benefits</h3><ul className="small stack list-disc" style={{ paddingLeft: 18, margin: 0 }}>{join.benefits.map((b) => <li key={b}>{b}</li>)}</ul></div>
            <div className="card"><h3>Requirements</h3><ul className="small stack list-disc" style={{ paddingLeft: 18, margin: 0 }}>{join.requirements.map((b) => <li key={b}>{b}</li>)}</ul></div>
            <div className="card"><h3>Selection process</h3><p className="small muted">Applications open after a session ends as current third-year members move into fourth year, or when a Community position becomes vacant. Selection includes auditions.</p><ol className="small stack list-decimal" style={{ paddingLeft: 18, margin: 0 }}>{join.process.map((b) => <li key={b}>{b}</li>)}</ol></div>
          </aside>
        </div>
        <section aria-labelledby="faq" style={{ marginTop: 64, maxWidth: 820 }}>
          <h2 id="faq">Frequently asked questions</h2>
          {FAQ.map(([q, a]) => <details key={q} className="card" style={{ marginTop: 12 }}><summary style={{ cursor: "pointer", fontWeight: 600 }}>{q}</summary><p className="muted" style={{ margin: "12px 0 0" }}>{a}</p></details>)}
          <JsonLd data={{ "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />
        </section>
        <style>{`@media (max-width: 900px){ .grid[style*="360px"]{ grid-template-columns: 1fr !important; } }`}</style>
      </div>
      <SiteFooter />
    </>
  );
}
