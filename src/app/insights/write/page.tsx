import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { PostEditor } from "@/components/post-editor";
import { PageHead } from "@/components/ui/misc";
import { getSetting } from "@/server/site";

export const metadata: Metadata = { title: "Write an article", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WritePage() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/insights/write");
  if (!v.perms.has("blog.create")) {
    const join = await getSetting("join");
    return (
      <div className="container" style={{ padding: "72px 24px" }}>
        <div className="card narrow">
          <h1 style={{ fontSize: "1.3rem" }}>Members can publish</h1>
          <p className="muted">Writing articles is a Community member feature. {v.emailVerified ? join.applicationsOpen ? "Apply to join the community to start publishing." : "Membership applications reopen at the start of each session." : "Verify your email first; membership applications open at the start of each session."}</p>
          {v.emailVerified ? join.applicationsOpen && <Link className="btn primary" href="/join">Apply for membership</Link> : <Link className="btn primary" href="/verify-email">Verify email</Link>}
        </div>
      </div>
    );
  }
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageHead eyebrow="CORTEX Insights" title="New article" />
      <div className="container" style={{ paddingBottom: 80 }}>
        <PostEditor categories={categories} initial={{ title: "", content: "", excerpt: "", coverUrl: null, categoryId: null, tags: [], references: [], status: "draft" }} />
      </div>
    </>
  );
}
