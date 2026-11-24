import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { DIFFICULTY } from "@/lib/constants";
import { parseList } from "@/lib/utils";
import { Act } from "@/components/ui/act";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";

export const metadata: Metadata = { title: "Research Radar" };

const FIELDS: FieldDef[] = [
  { name: "title", label: "Title", required: true },
  { name: "publisher", label: "Author / publisher", required: true },
  { name: "url", label: "Original URL", type: "url", required: true, full: true },
  { name: "summary", label: "Short summary (your own words)", type: "textarea", rows: 3, required: true },
  { name: "whyRead", label: "Why this is worth reading", type: "textarea", rows: 2 },
  { name: "prerequisites", label: "Recommended prerequisite knowledge" },
  { name: "topic", label: "Topic / category", required: true },
  { name: "tags", label: "Tags", type: "list" },
  { name: "difficulty", label: "Difficulty", type: "select", options: DIFFICULTY.map((d) => ({ value: d, label: d })), required: true },
  { name: "readMinutes", label: "Estimated reading time (min)", type: "number" },
  { name: "publishedOn", label: "Publication date", type: "date" },
  { name: "status", label: "Status", type: "select", options: ["published", "draft", "archived"].map((d) => ({ value: d, label: d })) },
  { name: "featured", label: "Feature on the home page", type: "checkbox" },
];

export default async function ResearchAdmin() {
  const v = await getViewer();
  if (!v?.perms.has("resource.curate")) notFound();
  const rows = await db.resource.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <div className="stack">
      <h1 className="admin-title">Research Radar</h1>
      <p className="muted small">Link to originals with a short summary of your own. Do not paste copyrighted article text.</p>
      <details className="panel create" open={rows.length === 0}>
        <summary>Add a resource</summary>
        <div className="inner"><AutoForm columns sticky url="/api/admin/resources" submitLabel="Add resource" reset initial={{ status: "published", difficulty: "intermediate" }} fields={FIELDS} successMessage="Resource added." /></div>
      </details>
      {rows.map((r) => (
        <details key={r.id} className="panel">
          <summary><span><b>{r.title}</b> <span className="muted small">{r.publisher}</span> <span className={`chip ${r.status === "published" ? "on" : ""}`}>{r.status}</span>{r.featured && <span className="chip solid" style={{ marginLeft: 6 }}>featured</span>}</span></summary>
          <div className="inner stack">
            <AutoForm columns sticky url={`/api/admin/resources/${r.id}`} method="PUT" submitLabel="Save changes" fields={FIELDS}
              initial={{ title: r.title, publisher: r.publisher, url: r.url, summary: r.summary, whyRead: r.whyRead ?? "", prerequisites: r.prerequisites ?? "", topic: r.topic, tags: parseList(r.tags), difficulty: r.difficulty, readMinutes: r.readMinutes ?? "", publishedOn: r.publishedOn, status: r.status, featured: r.featured }} />
            <Act url={`/api/admin/resources/${r.id}`} method="DELETE" confirm="Delete this resource?" className="btn sm danger">Delete</Act>
          </div>
        </details>
      ))}
    </div>
  );
}
