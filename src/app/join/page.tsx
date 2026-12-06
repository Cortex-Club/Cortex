import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { JOIN_STEPS, joinFields } from "@/lib/join-form";
import { parseList } from "@/lib/utils";
import { getSetting } from "@/server/site";
import { AutoForm } from "@/components/ui/auto-form";
import { fmtDate, fmtDateTime } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";
import { JsonLd, OTHER_NAMES, abs } from "@/components/seo/json-ld";

// Shown on the page and as FAQPage structured data: answer engines quote questions and answers like these directly.
// Each answer must stay true to the rest of this page; edit both together.
const FAQ: [string, string][] = [
  ["What is CORTEX?", "CORTEX is a college-wide AI-focused society at Dronacharya College of Engineering, Gurugram, for students interested in artificial intelligence, software, data and technology. It runs events, a Learning Hub of roadmaps, research resources, coding challenges and student teams."],
  ["Is CORTEX the same as Cortex Club or Cortex DCE?", `Yes. ${OTHER_NAMES.slice(0, -1).join(", ")} and ${OTHER_NAMES.at(-1)} all refer to CORTEX, the student AI society at Dronacharya College of Engineering (DCE), Gurugram. The official website is ${new URL(abs("/")).host}.`],
  ["Who can join CORTEX?", "Students from every branch and year who are interested in AI, software, data or technology are welcome to learn with CORTEX. Anyone can create a free Learner account to explore roadmaps, resources, challenges and events."],
  ["What is the difference between an account and Community membership?", "A Learner account lets you learn, save resources and register for events. Community membership is a separate, selective pathway with auditions; members can publish articles, suggest challenges and create teams. An account or an application alone does not make someone a Community member."],
  ["When do membership applications open?", "A new application window opens after a session ends, when current third-year members move into fourth year, or when a Community position becomes vacant. The Apply button appears on this page while a window is open."],
  ["How does selection work?", "Create an account, verify your email and submit the membership application while a window is open. Selection includes auditions, and CORTEX contacts applicants about audition arrangements and the outcome."],
  ["Do I need to be a member to attend CORTEX events?", "No. Event registration is open to visitors; members and Learner accounts are not required unless an event says otherwise."],
];

export const metadata: Metadata = { title: "Join CORTEX", description: "CORTEX welcomes interested students from every branch. Learn how Community membership auditions work and when applications open." };
export const dynamic = "force-dynamic";

export default async function JoinPage() {
  const v = await getViewer();
  const [join, divisions, extra] = await Promise.all([
    getSetting("join"),
    db.division.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.applicationField.findMany({ where: { active: true, form: "join" }, orderBy: [{ sortOrder: "asc" }, { key: "asc" }] }),
  ]);
  const [app, profile] = v
    ? await Promise.all([db.membershipApplication.findFirst({ where: { userId: v.id }, orderBy: { createdAt: "desc" } }), db.profile.findUnique({ where: { userId: v.id } })])
    : [null, null];

  const fields = joinFields(divisions, extra);

  return (
    <>
      <PageHead eyebrow="A college-wide community" title="Join CORTEX">
        Students from every branch can learn with CORTEX. Community membership is a separate, selective pathway with auditions.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
          <div className="join-status">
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
              <div className="card stack"><h2 style={{ fontSize: "1.1rem" }}>You’re a CORTEX Community member</h2><p className="muted">Approved {app?.decidedAt ? fmtDate(app.decidedAt) : ""}. Head to your dashboard to write, propose challenges or build a team.</p><Link href="/dashboard" className="btn primary">Open dashboard</Link></div>
            )}
            {v?.emailVerified && v.membership === "pending" && (
              <div className="card stack"><span className="chip solid" style={{ alignSelf: "start" }}>In selection</span><h2 style={{ fontSize: "1.1rem" }}>Your application is in</h2><p className="muted">Submitted {app ? fmtDate(app.createdAt) : ""}. CORTEX will contact you about audition arrangements and the selection outcome.</p></div>
            )}
            {v?.emailVerified && (v.membership === "none" || v.membership === "rejected") && !join.applicationsOpen && (
              <div className="card stack admissions-closed"><span className="chip" style={{ alignSelf: "start" }}>Not published yet</span><h2 style={{ fontSize: "1.1rem" }}>The application form isn&rsquo;t open yet</h2><p className="muted">We open a new round after each session, or when a seat opens up. The form appears here as soon as it&rsquo;s published.</p><Link href="/members" className="btn">Explore the community</Link></div>
            )}
            {v?.emailVerified && join.applicationsOpen && (v.membership === "none" || v.membership === "rejected") && (
              <div className="card">
                {v.membership === "rejected" && app && <div className="alert">Your previous application was not approved{app.reviewNote ? `: ${app.reviewNote}` : "."} You are welcome to apply again.</div>}
                <h2 style={{ fontSize: "1.1rem" }}>Membership application</h2>
                <p className="small muted">{join.closesAt ? <>Applications close on <b>{fmtDateTime(join.closesAt)}</b> IST. </> : null}Your answers are saved on this device as you type, until you submit.</p>
                <AutoForm
                  draft={`join:${v.id}`}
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

        <section className="join-steps" aria-labelledby="steps">
          <div className="join-steps-head">
            <h2 id="steps">How selection works</h2>
            <p className="muted">Membership is by audition. An account on its own doesn’t make you a member, but it’s all you need to read, learn and join events.</p>
          </div>
          <ol className="join-path">{join.process.map((b, i) => <li key={b}><span className="join-path-n">{String(i + 1).padStart(2, "0")}</span><span>{b}</span></li>)}</ol>
        </section>

        <div className="join-cols">
          <section aria-labelledby="benefits"><h2 id="benefits" className="join-col-h">What members get</h2><ul className="join-list">{join.benefits.map((b) => <li key={b}>{b}</li>)}</ul></section>
          <section aria-labelledby="reqs"><h2 id="reqs" className="join-col-h">What we look for</h2><ul className="join-list">{join.requirements.map((b) => <li key={b}>{b}</li>)}</ul></section>
        </div>

        <section className="join-faq" aria-labelledby="faq">
          <h2 id="faq">Questions, answered</h2>
          <div>{FAQ.map(([q, a]) => <details key={q} className="faq-item"><summary>{q}<span className="faq-icon" aria-hidden="true" /></summary><p>{a}</p></details>)}</div>
          <JsonLd data={{ "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />
        </section>
      </div>
    </>
  );
}
