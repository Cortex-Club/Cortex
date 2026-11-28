import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { DIFFICULTY, skillOptions } from "@/lib/constants";
import { AutoForm } from "@/components/ui/auto-form";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Suggest a challenge" };
export const dynamic = "force-dynamic";

export default async function SuggestPage() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/problems/suggest");
  if (!v.perms.has("problem.suggest")) {
    return (
      <div className="container" style={{ padding: "72px 24px" }}>
        <div className="card narrow"><h1 style={{ fontSize: "1.3rem" }}>Community members can suggest challenges</h1><p className="muted">Suggesting problems is a CORTEX Community member feature. Membership selection includes auditions; applications open after a session ends as third-year members move into fourth year, or when a Community position becomes vacant.</p><Link href="/join" className="btn">View membership details</Link></div>
      </div>
    );
  }
  const autoApproved = v.perms.has("problem.approve");
  return (
    <>
      <PageHead eyebrow="Problem Lab" title="Suggest a challenge">{autoApproved ? "As an administrator your suggestion is published immediately." : "An administrator reviews every suggestion before it becomes public. You can follow its status from your dashboard."}</PageHead>
      <div className="container" style={{ paddingBottom: 80, maxWidth: 820 }}>
        <div className="card">
          <AutoForm
            columns
            url="/api/problems"
            submitLabel="Submit for review"
            redirect="/problems/{slug}"
            fields={[
              { name: "title", label: "Title", required: true, full: true },
              { name: "description", label: "Problem description", type: "textarea", rows: 6, required: true, help: "What exactly needs solving? Include data, constraints and what 'good' looks like." },
              { name: "whyMatters", label: "Why does it matter?", type: "textarea", rows: 3 },
              { name: "expectedOutcome", label: "Expected outcome", type: "textarea", rows: 3 },
              { name: "concepts", label: "Relevant technical concepts", type: "list", placeholder: "e.g. Cross-validation, Calibration" },
              { name: "skills", label: "Required skills", type: "tags", options: skillOptions(), creatable: true, max: 12, placeholder: "Pick or type a skill" },
              { name: "difficulty", label: "Difficulty", type: "select", options: DIFFICULTY.map((d) => ({ value: d, label: d })), required: true },
              { name: "deadline", label: "Deadline (optional)", type: "date" },
              { name: "direction", label: "Suggested project direction", type: "textarea", rows: 3 },
              { name: "resources", label: "Suggested resources", type: "textarea", rows: 3 },
            ]}
          />
        </div>
      </div>
    </>
  );
}
