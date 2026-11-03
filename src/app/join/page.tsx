import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMIC_YEARS, BRANCHES } from "@/lib/constants";
import { parseList } from "@/lib/utils";
import { getSetting } from "@/server/site";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";
import { PageHead, fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Join CORTEX", description: "Apply to become a CORTEX Community member." };
export const dynamic = "force-dynamic";

export default async function JoinPage() {
  const v = await getViewer();
  const [join, divisions, extra] = await Promise.all([
    getSetting("join"),
    db.division.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.applicationField.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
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
    { name: "experience", label: "Projects & experience", type: "textarea", rows: 4 },
    { name: "motivation", label: "Why do you want to join CORTEX?", type: "textarea", rows: 5, required: true, help: "At least 30 characters." },
    ...extra.map((f): FieldDef => ({ name: `answers.${f.key}`, label: f.label, help: f.help ?? undefined, required: f.required, type: f.type === "select" ? "select" : f.type === "textarea" ? "textarea" : "text", options: parseList(f.options).map((o) => ({ value: o, label: o })) })),
  ];

  return (
    <>
      <PageHead eyebrow="Join CORTEX" title="Join the community">Anyone can learn on CORTEX. Community membership is a separate step — an administrator reviews each application.</PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) 360px", gap: 48, alignItems: "start" }}>
          <div>
            {!v && (
              <div className="card stack">
                <h2 style={{ fontSize: "1.1rem" }}>Start with an account</h2>
                <p className="muted">{join.applicationsOpen ? "Create a free account (any email works), verify it, then apply for Community membership." : "We are not accepting membership applications right now. You can still create an account to explore and learn on CORTEX."}</p>
                <div className="row"><Link href="/register" className="btn primary">Create account</Link><Link href="/login?next=/join" className="btn">Sign in</Link></div>
              </div>
            )}
            {v && !v.emailVerified && (
              <div className="card stack"><h2 style={{ fontSize: "1.1rem" }}>Verify your email first</h2><p className="muted">{join.applicationsOpen ? "We need a verified email before you can apply." : "Verifying your email prepares your account for the next membership window."}</p><Link href="/verify-email" className="btn primary">Verify email</Link></div>
            )}
            {v?.emailVerified && v.membership === "approved" && (
              <div className="card stack"><h2 style={{ fontSize: "1.1rem" }}>You are a CORTEX Community member 🎉</h2><p className="muted">Approved {app?.decidedAt ? fmtDate(app.decidedAt) : ""}. Head to your dashboard to write, propose challenges or build a team.</p><Link href="/dashboard" className="btn primary">Open dashboard</Link></div>
            )}
            {v?.emailVerified && v.membership === "pending" && (
              <div className="card stack"><span className="chip solid" style={{ alignSelf: "start" }}>Pending review</span><h2 style={{ fontSize: "1.1rem" }}>Your application is in</h2><p className="muted">Submitted {app ? fmtDate(app.createdAt) : ""}. You will receive an email when an administrator has decided. You do not need to do anything else.</p></div>
            )}
            {v?.emailVerified && (v.membership === "none" || v.membership === "rejected") && !join.applicationsOpen && (
              <div className="card stack admissions-closed"><span className="chip" style={{ alignSelf: "start" }}>Admissions closed</span><h2 style={{ fontSize: "1.1rem" }}>Applications open at the start of each session</h2><p className="muted">You can still explore CORTEX and prepare your profile. Check back here when the next membership window opens.</p><Link href="/members" className="btn">Explore the community</Link></div>
            )}
            {v?.emailVerified && join.applicationsOpen && (v.membership === "none" || v.membership === "rejected") && (
              <div className="card">
                {v.membership === "rejected" && app && <div className="alert">Your previous application was not approved{app.reviewNote ? `: ${app.reviewNote}` : "."} You are welcome to apply again.</div>}
                <h2 style={{ fontSize: "1.1rem" }}>Membership application</h2>
                <AutoForm
                  columns
                  url="/api/membership"
                  submitLabel="Submit application"
                  successMessage="Application submitted. We will email you once it is reviewed."
                  initial={{ fullName: profile?.displayName ?? "", branch: profile?.branch ?? "", academicYear: profile?.academicYear ?? "", interests: parseList(profile?.interests), skills: parseList(profile?.skills), githubUrl: profile?.githubUrl ?? "", xUrl: profile?.xUrl ?? "" }}
                  fields={fields}
                />
              </div>
            )}
          </div>
          <aside className="stack">
            <div className="card"><h3>Benefits</h3><ul className="small stack" style={{ paddingLeft: 18, margin: 0 }}>{join.benefits.map((b) => <li key={b}>{b}</li>)}</ul></div>
            <div className="card"><h3>Requirements</h3><ul className="small stack" style={{ paddingLeft: 18, margin: 0 }}>{join.requirements.map((b) => <li key={b}>{b}</li>)}</ul></div>
            <div className="card"><h3>Process</h3><ol className="small stack" style={{ paddingLeft: 18, margin: 0 }}>{join.process.map((b) => <li key={b}>{b}</li>)}</ol></div>
          </aside>
        </div>
        <style>{`@media (max-width: 900px){ .grid[style*="360px"]{ grid-template-columns: 1fr !important; } }`}</style>
      </div>
    </>
  );
}
