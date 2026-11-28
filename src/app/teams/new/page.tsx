import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { AutoForm } from "@/components/ui/auto-form";
import { PageHead } from "@/components/ui/page-head";
import { skillOptions } from "@/lib/constants";

export const metadata: Metadata = { title: "Create a team", description: "Start a CORTEX project team around a challenge or idea.", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function NewTeamPage({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const { problem } = await searchParams;
  const v = await getViewer();
  if (!v) redirect("/login?next=/teams/new");
  if (!v.perms.has("team.create")) {
    return (
      <div className="container" style={{ padding: "72px 24px" }}>
        <div className="card narrow"><h1 style={{ fontSize: "1.3rem" }}>Community members can create teams</h1><p className="muted">Team creation is limited to selected CORTEX Community members. Selection includes auditions; applications open after a session ends as third-year members move into fourth year, or when a Community position becomes vacant.</p><Link href="/join" className="btn">View membership details</Link></div>
      </div>
    );
  }
  const problems = await db.problem.findMany({ where: { approval: "approved", stage: { not: "completed" } }, orderBy: { title: "asc" }, select: { id: true, title: true } });
  return (
    <>
      <PageHead eyebrow="Collaboration" title="Create a team">Teams bring members together across divisions.</PageHead>
      <div className="container" style={{ paddingBottom: 80, maxWidth: 820 }}>
        <div className="card">
          <AutoForm
            columns
            url="/api/teams"
            submitLabel="Create team"
            redirect="/teams/{slug}"
            initial={{ problemId: problem ?? "", positions: 2, maxSize: 5 }}
            fields={[
              { name: "name", label: "Team name", required: true },
              { name: "problemId", label: "Associated challenge (optional)", type: "select", options: problems.map((p) => ({ value: p.id, label: p.title })) },
              { name: "description", label: "Description", type: "textarea", rows: 4, required: true },
              { name: "objective", label: "Project objective", type: "textarea", rows: 3 },
              { name: "skills", label: "Required skills", type: "tags", options: skillOptions(), creatable: true, max: 12, placeholder: "Pick or type a skill" },
              { name: "positions", label: "Open positions", type: "number" },
              { name: "maxSize", label: "Maximum team size", type: "number" },
              { name: "repoUrl", label: "Repository (optional)", type: "url", placeholder: "https://github.com/…" },
            ]}
          />
        </div>
      </div>
    </>
  );
}
