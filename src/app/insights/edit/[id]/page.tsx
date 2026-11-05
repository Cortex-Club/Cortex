import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import { PostEditor } from "@/components/post-editor";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Edit article", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  if (!v) redirect(`/login?next=/insights/edit/${id}`);
  const p = await db.post.findUnique({ where: { id }, include: { tags: { include: { tag: true } } } });
  if (!p || p.authorId !== v.id || !v.perms.has("blog.create")) notFound();
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageHead eyebrow="CORTEX Insights" title="Edit article" />
      <div className="container" style={{ paddingBottom: 80 }}>
        <PostEditor
          categories={categories}
          initial={{ id: p.id, slug: p.slug, title: p.title, content: p.content, excerpt: p.excerpt ?? "", coverUrl: p.coverUrl, categoryId: p.categoryId, tags: p.tags.map((t) => t.tag.name), references: parseJson(p.references, []), status: p.status }}
        />
      </div>
    </>
  );
}
