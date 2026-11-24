import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";

export const metadata: Metadata = { title: "Categories & tags" };

export default async function Taxonomy() {
  const v = await getViewer();
  if (!v?.perms.has("taxonomy.manage")) notFound();
  const [cats, tags] = await Promise.all([
    db.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { posts: true } } } }),
    db.tag.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { posts: true } } } }),
  ]);
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Categories &amp; tags</h1>
      <p className="muted small">Categories describe what an article is about (for example LLMs). They are separate from the three CORTEX divisions.</p>
      <section className="card stack" aria-labelledby="cats">
        <h2 id="cats" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Categories</h2>
        {cats.map((c) => (
          <div key={c.id} className="row between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10, alignItems: "flex-end" }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <AutoForm url={`/api/admin/categories/${c.id}`} method="PUT" submitLabel="Rename" initial={{ name: c.name }} fields={[{ name: "name", label: `${c._count.posts} article${c._count.posts === 1 ? "" : "s"}` }]} />
            </div>
            <Act url={`/api/admin/categories/${c.id}`} method="DELETE" confirm={`Delete “${c.name}”? Articles become uncategorised.`} className="btn sm danger">Delete</Act>
          </div>
        ))}
        <AutoForm url="/api/admin/categories" submitLabel="Add category" reset successMessage="Category added." fields={[{ name: "name", label: "New category" }]} />
      </section>
      <section className="card" aria-labelledby="tg">
        <h2 id="tg" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Tags</h2>
        <p className="small muted">Tags are created by authors. Remove unwanted or duplicate tags here.</p>
        <div className="chips">
          {tags.map((t) => (
            <span key={t.id} className="chip">#{t.name} · {t._count.posts} <Act url={`/api/admin/tags/${t.id}`} method="DELETE" confirm={`Delete tag #${t.name}?`} className="linkish">✕</Act></span>
          ))}
          {tags.length === 0 && <span className="muted small">No tags yet.</span>}
        </div>
      </section>
    </div>
  );
}
