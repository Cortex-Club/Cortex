import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { PROBLEM_STAGES, STAGE_LABEL } from "@/lib/constants";
import { getProblem } from "@/server/problems";
import { Act, Toggle } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";
import { DifficultyChip, fmtDate } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";
import { getSetting } from "@/server/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProblem(null, slug);
  return { title: p?.title ?? "Challenge", description: p?.description.slice(0, 160) };
}

export default async function ProblemPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const v = await getViewer();
  const [p, join] = await Promise.all([getProblem(v, slug), getSetting("join")]);
  if (!p) notFound();
  const canParticipate = !!v?.perms.has("problem.participate");
  const canSave = !!v?.perms.has("library.save");
  const canReview = !!v?.perms.has("problem.approve");
  const currentIdx = PROBLEM_STAGES.indexOf(p.stage as (typeof PROBLEM_STAGES)[number]);

  return (
    <>
      <PageHead eyebrow={`Problem Lab · ${STAGE_LABEL[p.stage]}`} title={p.title} />
      <div className="container" style={{ paddingBottom: 80 }}>
        {p.approval !== "approved" && (
          <div className="alert warn" role="status">
            {p.approval === "pending" ? "Awaiting review by a CORTEX administrator — only you and reviewers can see this." : `This suggestion was not approved${p.reviewNote ? `: ${p.reviewNote}` : "."}`}
            {canReview && (
              <span className="row" style={{ marginTop: 10 }}>
                <Act url={`/api/admin/problems/${p.id}/decision`} body={{ decision: "approve" }} className="btn sm primary">Approve</Act>
                <Act url={`/api/admin/problems/${p.id}/decision`} body={{ decision: "reject" }} promptReason="Note for the author (optional):" className="btn sm danger">Reject</Act>
              </span>
            )}
          </div>
        )}

        <ol className="row" style={{ listStyle: "none", padding: 0, gap: 8, marginBottom: 32 }} aria-label="Lifecycle">
          {PROBLEM_STAGES.map((s, i) => (
            <li key={s} className={`chip ${i < currentIdx ? "on" : ""} ${i === currentIdx ? "solid" : ""}`} aria-current={i === currentIdx ? "step" : undefined}>{STAGE_LABEL[s]}</li>
          ))}
        </ol>

        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) 320px", gap: 40, alignItems: "start" }}>
          <div className="stack">
            <section><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", marginBottom: 14 }}>The problem</h2><p style={{ whiteSpace: "pre-wrap" }}>{p.description}</p></section>
            {p.whyMatters && <section><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", marginBottom: 14 }}>Why it matters</h2><p style={{ whiteSpace: "pre-wrap" }}>{p.whyMatters}</p></section>}
            {p.expectedOutcome && <section><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", marginBottom: 14 }}>Expected outcome</h2><p style={{ whiteSpace: "pre-wrap" }}>{p.expectedOutcome}</p></section>}
            {p.direction && <section><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", marginBottom: 14 }}>Suggested direction</h2><p style={{ whiteSpace: "pre-wrap" }}>{p.direction}</p></section>}
            {p.resources && <section><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em", marginBottom: 14 }}>Suggested resources</h2><p style={{ whiteSpace: "pre-wrap" }}>{p.resources}</p></section>}

            {p.approval === "approved" && (
              <section aria-labelledby="subs">
                <h2 id="subs" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Submissions</h2>
                {p.submissions.length === 0 && <p className="muted">No submissions yet.</p>}
                {p.submissions.map((s) => (
                  <div key={s.id} className="card" style={{ marginBottom: 12 }}>
                    <div className="row between">
                      <span><Link href={`/members/${s.slug}`} className="link">{s.by}</Link> <span className="muted small">· {fmtDate(s.createdAt)}</span></span>
                      <span className={`chip ${s.status === "accepted" ? "solid" : ""}`}>{s.status.replace("_", " ")}</span>
                    </div>
                    <p className="small" style={{ whiteSpace: "pre-wrap" }}>{s.summary}</p>
                    <div className="row small"><a href={s.repoUrl} target="_blank" rel="noopener noreferrer" className="link">Repository ↗</a>{s.demoUrl && <a href={s.demoUrl} target="_blank" rel="noopener noreferrer" className="link">Demo ↗</a>}</div>
                    {s.reviewNote && <p className="small muted" style={{ marginBottom: 0 }}>Reviewer: {s.reviewNote}</p>}
                    {canReview && (
                      <div className="row" style={{ marginTop: 10 }}>
                        <Act url={`/api/admin/problems/submissions/${s.id}/review`} body={{ status: "accepted", complete: true }} className="btn sm primary">Accept &amp; complete</Act>
                        <Act url={`/api/admin/problems/submissions/${s.id}/review`} body={{ status: "changes_requested" }} promptReason="What should change?" className="btn sm">Request changes</Act>
                      </div>
                    )}
                  </div>
                ))}
                {canParticipate && p.stage !== "completed" && (
                  <details className="panel">
                    <summary>Submit your work</summary>
                    <div className="inner">
                      <AutoForm
                        url={`/api/problems/${p.id}/submissions`}
                        submitLabel="Submit"
                        successMessage="Submitted for review."
                        reset
                        fields={[
                          { name: "repoUrl", label: "GitHub repository", type: "url", placeholder: "https://github.com/…", required: true },
                          { name: "demoUrl", label: "Demo link (optional)", type: "url", placeholder: "https://…" },
                          { name: "teamId", label: "Submit on behalf of a team (optional)", type: "select", options: p.myTeams.map((t) => ({ value: t.id, label: t.name })) },
                          { name: "summary", label: "What did you build?", type: "textarea", required: true },
                        ]}
                      />
                    </div>
                  </details>
                )}
              </section>
            )}
          </div>

          <aside className="stack" style={{ position: "sticky", top: "calc(var(--header-h) + 20px)" }}>
            <div className="card">
              <div className="row" style={{ marginBottom: 12 }}><DifficultyChip level={p.difficulty} />{p.deadline && <span className="chip">Due {fmtDate(p.deadline)}</span>}</div>
              <div className="small muted" style={{ marginBottom: 14 }}>Suggested by <Link href={`/members/${p.suggestedBy.slug}`} className="link">{p.suggestedBy.name}</Link> · {p.interested} interested</div>
              {p.approval === "approved" && (
                <div className="problem-actions">
                  {canParticipate ? (
                    <>
                      <Toggle url={`/api/problems/${p.id}/interest`} initial={p.myInterest} onLabel="✓ You're interested" offLabel="I'm interested" field="interested" className="btn primary" />
                      {p.stage !== "in_progress" && p.stage !== "completed" && <Act url={`/api/problems/${p.id}/start`} className="btn">Start working on this</Act>}
                      <Link href={`/teams/new?problem=${p.id}`} className="btn">Form a team</Link>
                    </>
                  ) : (
                    <p className="small muted">{v ? "Members can express interest, form teams and submit work." : <><Link href="/login" className="link">Sign in</Link> as a member to take part.</>}{v && !v.isMember && join.applicationsOpen && <> <Link href="/join" className="link">Apply for this audition round</Link>.</>}{v && !v.isMember && !join.applicationsOpen && <> Applications open after a session ends as third-year members move into fourth year, or when a Community position becomes vacant. Selection includes auditions.</>}</p>
                  )}
                  <Toggle url={`/api/problems/${p.id}/save`} initial={p.saved} onLabel="Saved" offLabel="Save for later" field="saved" signInHref={v ? undefined : "/login"} className="btn" />
                </div>
              )}
              {canReview && p.approval === "approved" && (
                <details style={{ marginTop: 16 }}>
                  <summary className="small" style={{ cursor: "pointer" }}>Reviewer: set status</summary>
                  <div className="row" style={{ marginTop: 8 }}>{PROBLEM_STAGES.map((s) => <Act key={s} url={`/api/admin/problems/${p.id}/stage`} body={{ stage: s }} className={`btn sm ${p.stage === s ? "primary" : ""}`}>{STAGE_LABEL[s]}</Act>)}</div>
                </details>
              )}
            </div>
            <div className="card">
              <h3>Skills</h3><div className="chips">{p.skills.length ? p.skills.map((s) => <span key={s} className="chip">{s}</span>) : <span className="muted small">—</span>}</div>
              <h3 style={{ marginTop: 18 }}>Concepts</h3><div className="chips">{p.concepts.length ? p.concepts.map((s) => <span key={s} className="chip on">{s}</span>) : <span className="muted small">—</span>}</div>
            </div>
            {p.teams.length > 0 && (
              <div className="card"><h3>Teams working on it</h3><ul className="stack small" style={{ listStyle: "none", padding: 0, margin: 0 }}>{p.teams.map((t) => <li key={t.slug}><Link href={`/teams/${t.slug}`} className="link">{t.name}</Link> <span className="muted">· {t.members}/{t.maxSize} · {t.status}</span></li>)}</ul></div>
            )}
          </aside>
        </div>
        <style>{`@media (max-width: 900px){ .grid[style*="320px"]{ grid-template-columns: 1fr !important; } .grid[style*="320px"] aside{ position: static !important; } }`}</style>
      </div>
    </>
  );
}
